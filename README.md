# Notion to Markdown Exporter

Notion 페이지의 내용을 마크다운 파일로 내보내는 Node.js 스크립트입니다.

## 설치

```bash
npm install
```

## 사용법

```bash
# 페이지 ID로 내보내기
node src/index.js <page-id>

# Notion URL로 내보내기
node src/index.js https://notion.so/My-Page-abc123def456

# 특정 경로에 저장
node src/index.js <page-id> ./output/my-page.md
```

## 환경 변수

`.env` 파일에 API 키를 설정하세요:

```
NOTION_API_KEY=your_notion_api_key_here
```

## Notion Integration 설정

1. [Notion Integrations](https://www.notion.so/my-integrations)에서 새 Integration 생성
2. API 키 복사
3. 내보낼 페이지에서 `...` → `연결` → 생성한 Integration 선택

## 지원하는 블록 타입

- 텍스트: paragraph, heading 1/2/3
- 리스트: bulleted, numbered, to-do
- 코드 블록
- 인용문, 콜아웃
- 이미지, 북마크
- 테이블
- 토글
- 구분선
- 수식

## 출력 예시

기본적으로 `output/` 디렉토리에 `<페이지제목>.md` 형식으로 저장됩니다.

