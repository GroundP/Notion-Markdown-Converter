import "dotenv/config";
import { mkdir, writeFile } from "fs/promises";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import {
  createNotionClient,
  getPageWithBlocks,
  getPageTitle,
  extractChildPages,
} from "./notion-client.js";
import { pageToMarkdown, blocksToMarkdownWithLinks } from "./block-to-md.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * 페이지 ID 정규화 (URL에서 ID 추출 또는 하이픈 제거)
 * @param {string} input - 페이지 ID 또는 URL
 * @returns {string} 정규화된 페이지 ID
 */
function normalizePageId(input) {
  // URL인 경우 ID 추출
  if (input.includes("notion.so") || input.includes("notion.site")) {
    const match = input.match(/([a-f0-9]{32}|[a-f0-9-]{36})(?:\?|$)/i);
    if (match) {
      return match[1].replace(/-/g, "");
    }
    // URL 끝에서 ID 추출 시도
    const parts = input.split(/[-?]/);
    for (let i = parts.length - 1; i >= 0; i--) {
      const part = parts[i].replace(/[^a-f0-9]/gi, "");
      if (part.length === 32) {
        return part;
      }
    }
  }

  // 하이픈 제거
  return input.replace(/-/g, "");
}

/**
 * 파일명으로 사용할 수 있도록 문자열 정제
 * @param {string} title - 원본 제목
 * @returns {string} 정제된 파일명
 */
function sanitizeFilename(title) {
  return title
    .replace(/[<>:"/\\|?*]/g, "") // 파일명에 사용할 수 없는 문자 제거
    .replace(/\s+/g, "_") // 공백을 언더스코어로
    .slice(0, 100); // 최대 100자
}

/**
 * CLI 옵션 파싱
 * @param {string[]} args - 명령줄 인자
 * @returns {Object} 파싱된 옵션
 */
function parseArgs(args) {
  const options = {
    pageInput: null,
    outputDir: null,
    recursive: false,
    flat: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "-r" || arg === "--recursive") {
      options.recursive = true;
    } else if (arg === "--flat") {
      options.flat = true;
    } else if (arg === "-o" || arg === "--output") {
      options.outputDir = args[++i];
    } else if (!arg.startsWith("-") && !options.pageInput) {
      options.pageInput = arg;
    }
  }

  return options;
}

/**
 * 단일 페이지를 마크다운으로 내보내기
 * @param {Object} params - 내보내기 파라미터
 */
async function exportPage(notion, pageId, outputDir, options = {}) {
  const { page, blocks } = await getPageWithBlocks(notion, pageId);
  const title = getPageTitle(page);

  // 하위 페이지 추출
  const childPages = extractChildPages(blocks);

  // 하위 페이지 링크 매핑 생성 (child_page ID -> 상대 경로)
  const linkMap = new Map();
  for (const child of childPages) {
    const childFilename = sanitizeFilename(child.title) + ".md";
    if (options.flat) {
      linkMap.set(child.id, `./${childFilename}`);
    } else {
      const childDir = sanitizeFilename(title);
      linkMap.set(child.id, `./${childDir}/${childFilename}`);
    }
  }

  // 마크다운으로 변환 (하위 페이지 링크 포함)
  const markdown = blocksToMarkdownWithLinks(title, blocks, linkMap);

  // 파일 저장
  const filename = sanitizeFilename(title) + ".md";
  const filePath = join(outputDir, filename);
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, markdown, "utf-8");

  console.log(`   ✅ ${title} -> ${filePath}`);

  return { title, childPages, filePath };
}

/**
 * 재귀적으로 페이지와 하위 페이지들을 내보내기
 * @param {Object} notion - Notion 클라이언트
 * @param {string} pageId - 시작 페이지 ID
 * @param {string} outputDir - 출력 디렉토리
 * @param {Object} options - 옵션
 * @param {number} depth - 현재 깊이 (로깅용)
 */
async function exportPageRecursively(notion, pageId, outputDir, options = {}, depth = 0) {
  const indent = "  ".repeat(depth);

  try {
    const { title, childPages } = await exportPage(notion, pageId, outputDir, options);

    if (childPages.length > 0) {
      console.log(`${indent}   📂 하위 페이지 ${childPages.length}개 발견`);

      // 하위 페이지들 내보내기
      for (const child of childPages) {
        let childOutputDir = outputDir;
        if (!options.flat) {
          // 계층적 구조: 하위 디렉토리 생성
          childOutputDir = join(outputDir, sanitizeFilename(title));
        }

        await exportPageRecursively(notion, child.id, childOutputDir, options, depth + 1);
      }
    }
  } catch (error) {
    console.error(`${indent}   ❌ 페이지 내보내기 실패 (${pageId}): ${error.message}`);
  }
}

/**
 * 메인 함수
 */
async function main() {
  const args = process.argv.slice(2);
  const options = parseArgs(args);

  if (!options.pageInput) {
    console.log(`
Notion to Markdown Exporter
===========================

사용법:
  node src/index.js <page-id-or-url> [options]

옵션:
  -r, --recursive    하위 페이지도 재귀적으로 내보내기
  --flat             모든 파일을 같은 디렉토리에 저장 (기본: 계층적 구조)
  -o, --output <dir> 출력 디렉토리 지정

예시:
  node src/index.js abc123def456...
  node src/index.js https://notion.so/My-Page-abc123 -r
  node src/index.js abc123def456 -r --flat
  node src/index.js abc123def456 -r -o ./docs

환경 변수:
  NOTION_API_KEY  - Notion API 키 (필수)
    `);
    process.exit(1);
  }

  // API 키 확인
  const apiKey = process.env.NOTION_API_KEY;
  if (!apiKey) {
    console.error("❌ NOTION_API_KEY 환경 변수가 설정되지 않았습니다.");
    console.error("   .env 파일에 NOTION_API_KEY=your_api_key 형식으로 추가하세요.");
    process.exit(1);
  }

  try {
    console.log("🔄 Notion 페이지를 가져오는 중...\n");

    // 페이지 ID 정규화
    const pageId = normalizePageId(options.pageInput);

    // Notion 클라이언트 생성
    const notion = createNotionClient(apiKey);

    // 출력 디렉토리 결정
    const outputDir = options.outputDir || join(__dirname, "..", "output");
    await mkdir(outputDir, { recursive: true });

    if (options.recursive) {
      console.log(
        `📁 재귀 모드: ${options.flat ? "플랫 (단일 디렉토리)" : "계층적 (하위 디렉토리)"}\n`
      );
      await exportPageRecursively(notion, pageId, outputDir, options);
    } else {
      // 단일 페이지만 내보내기
      const { page, blocks } = await getPageWithBlocks(notion, pageId);
      const title = getPageTitle(page);
      const childPages = extractChildPages(blocks);

      console.log(`   페이지 제목: ${title}`);
      console.log(`   블록 수: ${blocks.length}`);
      if (childPages.length > 0) {
        console.log(`   하위 페이지: ${childPages.length}개 (재귀 내보내기: -r 옵션 사용)`);
      }

      const markdown = pageToMarkdown(title, blocks);
      const filename = sanitizeFilename(title) + ".md";
      const filePath = join(outputDir, filename);

      await writeFile(filePath, markdown, "utf-8");

      console.log(`\n✅ 저장 완료: ${filePath}`);
      console.log(`   파일 크기: ${Buffer.byteLength(markdown, "utf-8")} bytes`);
    }

    console.log("\n🎉 내보내기 완료!");
  } catch (error) {
    if (error.code === "object_not_found") {
      console.error("❌ 페이지를 찾을 수 없습니다.");
      console.error("   - 페이지 ID가 올바른지 확인하세요.");
      console.error("   - Integration이 페이지에 연결되어 있는지 확인하세요.");
    } else if (error.code === "unauthorized") {
      console.error("❌ 인증 실패.");
      console.error("   - API 키가 올바른지 확인하세요.");
    } else {
      console.error("❌ 오류 발생:", error.message);
      if (process.env.DEBUG) {
        console.error(error);
      }
    }
    process.exit(1);
  }
}

main();
