/**
 * Notion 블록을 마크다운으로 변환하는 모듈
 */

/**
 * 리치 텍스트 배열을 마크다운 문자열로 변환
 * @param {Array} richTextArray - Notion 리치 텍스트 배열
 * @returns {string} 마크다운 문자열
 */
function richTextToMarkdown(richTextArray) {
  if (!richTextArray || richTextArray.length === 0) return "";

  return richTextArray
    .map((text) => {
      let content = text.plain_text;
      const annotations = text.annotations || {};

      // 링크 처리
      if (text.href) {
        content = `[${content}](${text.href})`;
      }

      // 인라인 코드
      if (annotations.code) {
        content = `\`${content}\``;
      }

      // 볼드
      if (annotations.bold) {
        content = `**${content}**`;
      }

      // 이탤릭
      if (annotations.italic) {
        content = `*${content}*`;
      }

      // 취소선
      if (annotations.strikethrough) {
        content = `~~${content}~~`;
      }

      // 밑줄 (마크다운 표준에는 없지만 HTML로 표현)
      if (annotations.underline) {
        content = `<u>${content}</u>`;
      }

      return content;
    })
    .join("");
}

/**
 * 단일 블록을 마크다운으로 변환
 * @param {Object} block - Notion 블록 객체
 * @param {number} indent - 들여쓰기 레벨
 * @param {Object} context - 변환 컨텍스트 (리스트 번호, 링크맵 등)
 * @returns {string} 마크다운 문자열
 */
function blockToMarkdown(block, indent = 0, context = {}) {
  const indentStr = "  ".repeat(indent);
  const type = block.type;
  const data = block[type];
  const linkMap = context.linkMap;

  let markdown = "";

  switch (type) {
    case "paragraph":
      markdown = richTextToMarkdown(data?.rich_text);
      break;

    case "heading_1":
      markdown = `# ${richTextToMarkdown(data?.rich_text)}`;
      break;

    case "heading_2":
      markdown = `## ${richTextToMarkdown(data?.rich_text)}`;
      break;

    case "heading_3":
      markdown = `### ${richTextToMarkdown(data?.rich_text)}`;
      break;

    case "bulleted_list_item":
      markdown = `${indentStr}- ${richTextToMarkdown(data?.rich_text)}`;
      break;

    case "numbered_list_item": {
      const num = context.listNumber || 1;
      markdown = `${indentStr}${num}. ${richTextToMarkdown(data?.rich_text)}`;
      break;
    }

    case "to_do": {
      const checked = data?.checked ? "x" : " ";
      markdown = `${indentStr}- [${checked}] ${richTextToMarkdown(data?.rich_text)}`;
      break;
    }

    case "toggle":
      markdown = `${indentStr}<details>\n${indentStr}<summary>${richTextToMarkdown(
        data?.rich_text
      )}</summary>\n`;
      break;

    case "code": {
      const language = data?.language || "";
      const code = richTextToMarkdown(data?.rich_text);
      markdown = `\`\`\`${language}\n${code}\n\`\`\``;
      break;
    }

    case "quote":
      markdown = `> ${richTextToMarkdown(data?.rich_text)}`;
      break;

    case "callout": {
      const icon = data?.icon?.emoji || "💡";
      const text = richTextToMarkdown(data?.rich_text);
      markdown = `> ${icon} ${text}`;
      break;
    }

    case "divider":
      markdown = "---";
      break;

    case "image": {
      const url = data?.file?.url || data?.external?.url || "";
      const caption = richTextToMarkdown(data?.caption) || "image";
      markdown = `![${caption}](${url})`;
      break;
    }

    case "video": {
      const url = data?.file?.url || data?.external?.url || "";
      markdown = `[Video](${url})`;
      break;
    }

    case "file": {
      const url = data?.file?.url || data?.external?.url || "";
      const name = data?.name || "file";
      markdown = `[${name}](${url})`;
      break;
    }

    case "bookmark": {
      const url = data?.url || "";
      const caption = richTextToMarkdown(data?.caption) || url;
      markdown = `[${caption}](${url})`;
      break;
    }

    case "link_preview": {
      const url = data?.url || "";
      markdown = `[${url}](${url})`;
      break;
    }

    case "embed": {
      const url = data?.url || "";
      markdown = `[Embed](${url})`;
      break;
    }

    case "equation":
      markdown = `$$${data?.expression || ""}$$`;
      break;

    case "table_of_contents":
      markdown = "[TOC]";
      break;

    case "breadcrumb":
      // 브레드크럼은 마크다운에서 의미가 없으므로 무시
      markdown = "";
      break;

    case "column_list":
      // 컬럼 리스트는 자식들을 처리
      markdown = "";
      break;

    case "column":
      // 컬럼은 자식들을 처리
      markdown = "";
      break;

    case "table":
      // 테이블은 자식(table_row)에서 처리
      markdown = "";
      break;

    case "table_row": {
      const cells = data?.cells || [];
      const cellTexts = cells.map((cell) => richTextToMarkdown(cell));
      markdown = `| ${cellTexts.join(" | ")} |`;
      break;
    }

    case "synced_block":
      // 동기화된 블록은 자식을 처리
      markdown = "";
      break;

    case "child_page": {
      const title = data?.title || "Untitled";
      // linkMap이 있고, 해당 블록 ID에 대한 링크가 있으면 사용
      if (linkMap && linkMap.has(block.id)) {
        const link = linkMap.get(block.id);
        markdown = `📄 [${title}](${link})`;
      } else {
        markdown = `📄 [${title}]`;
      }
      break;
    }

    case "child_database":
      markdown = `🗃️ [${data?.title || "Untitled Database"}]`;
      break;

    case "link_to_page":
      markdown = `🔗 [Linked Page]`;
      break;

    case "template":
      markdown = "";
      break;

    case "unsupported":
      markdown = "<!-- Unsupported block -->";
      break;

    default:
      markdown = `<!-- Unknown block type: ${type} -->`;
  }

  return markdown;
}

/**
 * 블록 배열을 마크다운으로 변환
 * @param {Array} blocks - Notion 블록 배열
 * @param {number} indent - 들여쓰기 레벨
 * @param {Object} options - 변환 옵션
 * @param {Map} options.linkMap - child_page ID -> 상대 경로 매핑 (선택사항)
 * @param {boolean} options.skipChildPageContent - child_page 내용 제외 여부
 * @returns {string} 마크다운 문자열
 */
export function blocksToMarkdown(blocks, indent = 0, options = {}) {
  const { linkMap = null, skipChildPageContent = false } = options;
  const lines = [];
  let listNumber = 1;
  let prevType = null;
  let isFirstTableRow = true;

  for (const block of blocks) {
    const type = block.type;

    // 리스트 번호 관리
    if (type === "numbered_list_item") {
      if (prevType !== "numbered_list_item") {
        listNumber = 1;
      }
    }

    // 테이블 헤더 구분선 처리
    if (type === "table_row") {
      const cells = block.table_row?.cells || [];
      const md = blockToMarkdown(block, indent, { listNumber, linkMap });
      lines.push(md);

      if (isFirstTableRow && cells.length > 0) {
        // 헤더와 본문 사이 구분선
        const separator = `| ${cells.map(() => "---").join(" | ")} |`;
        lines.push(separator);
        isFirstTableRow = false;
      }
    } else {
      isFirstTableRow = true;
      const md = blockToMarkdown(block, indent, { listNumber, linkMap });

      if (md) {
        lines.push(md);
      }
    }

    // 자식 블록 처리 (child_page는 skipChildPageContent 옵션에 따라 제외)
    if (block.children && block.children.length > 0) {
      // child_page 내용은 재귀 모드에서 제외 (별도 파일로 내보내기)
      if (type === "child_page" && skipChildPageContent) {
        // child_page 내용은 링크만 남기고 스킵
      } else {
        const childMd = blocksToMarkdown(block.children, indent + 1, options);
        if (childMd) {
          lines.push(childMd);
        }

        // toggle 블록 닫기
        if (type === "toggle") {
          lines.push(`${"  ".repeat(indent)}</details>`);
        }
      }
    }

    // 리스트 번호 증가
    if (type === "numbered_list_item") {
      listNumber++;
    }

    prevType = type;
  }

  return lines.join("\n");
}

/**
 * 페이지 전체를 마크다운으로 변환
 * @param {string} title - 페이지 제목
 * @param {Array} blocks - 블록 배열
 * @returns {string} 완전한 마크다운 문서
 */
export function pageToMarkdown(title, blocks) {
  const lines = [];

  // 제목 추가
  lines.push(`# ${title}`);
  lines.push("");

  // 블록 변환
  const content = blocksToMarkdown(blocks, 0, {});
  lines.push(content);

  return lines.join("\n");
}

/**
 * 페이지 전체를 마크다운으로 변환 (하위 페이지 링크 포함, 내용 제외)
 * @param {string} title - 페이지 제목
 * @param {Array} blocks - 블록 배열
 * @param {Map} linkMap - child_page ID -> 상대 경로 매핑
 * @returns {string} 완전한 마크다운 문서
 */
export function blocksToMarkdownWithLinks(title, blocks, linkMap) {
  const lines = [];

  // 제목 추가
  lines.push(`# ${title}`);
  lines.push("");

  // 블록 변환 (링크맵 포함, 하위 페이지 내용 제외)
  const content = blocksToMarkdown(blocks, 0, {
    linkMap,
    skipChildPageContent: true,
  });
  lines.push(content);

  return lines.join("\n");
}
