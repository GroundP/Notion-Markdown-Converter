import { Client } from "@notionhq/client";

/**
 * Notion API 클라이언트 초기화
 * @param {string} apiKey - Notion API 키
 * @returns {Client} Notion 클라이언트 인스턴스
 */
export function createNotionClient(apiKey) {
  return new Client({ auth: apiKey });
}

/**
 * 페이지 정보 조회
 * @param {Client} notion - Notion 클라이언트
 * @param {string} pageId - 페이지 ID
 * @returns {Promise<Object>} 페이지 정보
 */
export async function getPageInfo(notion, pageId) {
  const page = await notion.pages.retrieve({ page_id: pageId });
  return page;
}

/**
 * 페이지 제목 추출
 * @param {Object} page - 페이지 객체
 * @returns {string} 페이지 제목
 */
export function getPageTitle(page) {
  // 1. properties 객체에서 type이 "title"인 프로퍼티 찾기 (데이터베이스 페이지)
  if (page.properties) {
    for (const [key, prop] of Object.entries(page.properties)) {
      if (prop.type === "title" && prop.title) {
        const title = prop.title.map((t) => t.plain_text).join("");
        if (title) return title;
      }
    }
  }

  // 2. child_page인 경우 (일반 하위 페이지)
  if (page.child_page?.title) {
    return page.child_page.title;
  }

  return "Untitled";
}

/**
 * 블록의 자식 블록들을 재귀적으로 조회
 * @param {Client} notion - Notion 클라이언트
 * @param {string} blockId - 블록 ID
 * @returns {Promise<Array>} 블록 배열 (자식 포함)
 */
export async function getBlocksRecursively(notion, blockId) {
  const blocks = [];
  let cursor = undefined;

  do {
    const response = await notion.blocks.children.list({
      block_id: blockId,
      start_cursor: cursor,
      page_size: 100,
    });

    for (const block of response.results) {
      // 자식이 있는 블록은 재귀적으로 조회
      if (block.has_children) {
        block.children = await getBlocksRecursively(notion, block.id);
      }
      blocks.push(block);
    }

    cursor = response.has_more ? response.next_cursor : undefined;
  } while (cursor);

  return blocks;
}

/**
 * 페이지의 모든 블록 조회 (페이지 정보 포함)
 * @param {Client} notion - Notion 클라이언트
 * @param {string} pageId - 페이지 ID
 * @returns {Promise<{page: Object, blocks: Array}>} 페이지 정보와 블록 배열
 */
export async function getPageWithBlocks(notion, pageId) {
  const [page, blocks] = await Promise.all([
    getPageInfo(notion, pageId),
    getBlocksRecursively(notion, pageId),
  ]);

  return { page, blocks };
}

/**
 * 블록 배열에서 child_page 블록들을 추출
 * @param {Array} blocks - 블록 배열
 * @returns {Array<{id: string, title: string}>} 하위 페이지 정보 배열
 */
export function extractChildPages(blocks) {
  const childPages = [];

  function traverse(blockList) {
    for (const block of blockList) {
      if (block.type === "child_page") {
        childPages.push({
          id: block.id,
          title: block.child_page?.title || "Untitled",
        });
      }
      if (block.children && block.children.length > 0) {
        traverse(block.children);
      }
    }
  }

  traverse(blocks);
  return childPages;
}
