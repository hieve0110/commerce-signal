// 공유 링크용 서버 함수: /u/<글ID>  (vercel.json에서 이 함수로 연결)
//
// 카카오톡·슬랙 같은 메신저는 링크 미리보기를 만들 때 자바스크립트를 실행하지 않고,
// 주소의 # 뒤쪽은 서버로 보내지지도 않아요. 그래서 #/u/<ID> 링크는 어떤 글이든 같은 미리보기가 나와요.
// 이 함수는 시트에서 글을 찾아 제목(og:title)과 요약(og:description)을 넣은 HTML을 돌려주고,
// 사람이 열면 바로 /#/u/<ID> 화면으로 넘겨요.
import { loadSheet } from '../collector/lib.mjs';

const SITE_NAME = 'Commerce Signal';
const DEFAULT_DESCRIPTION = '커머스 경쟁사의 공지와 업데이트를 매일 아침 브리핑으로';

export default async function handler(req, res) {
  const id = String(req.query?.id || '').trim();
  const item = id ? await findItem(id).catch(() => null) : null;

  const origin = `https://${req.headers['x-forwarded-host'] || req.headers.host}`;
  const shareUrl = `${origin}/u/${encodeURIComponent(id)}`;
  const appUrl = id ? `/#/u/${encodeURIComponent(id)}` : '/';

  const title = item ? (item.headline || item.title) : SITE_NAME;
  const source = item ? [item.company, item.kind === 'news' ? item.press : item.service, String(item.published_at).slice(0, 10)].filter(Boolean).join(' · ') : '';
  const description = item ? [item.key_takeaway || item.summary, source].filter(Boolean).join(' — ') : DEFAULT_DESCRIPTION;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  // 같은 글은 5분 동안 캐시해서 시트를 매번 읽지 않아요
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=86400');
  res.status(item || !id ? 200 : 404).send(`<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}${item ? ` | ${SITE_NAME}` : ''}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(shareUrl)}">
<meta property="og:locale" content="ko_KR">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<link rel="canonical" href="${esc(shareUrl)}">
<meta http-equiv="refresh" content="0; url=${esc(appUrl)}">
<script>location.replace(${JSON.stringify(appUrl)});</script>
</head>
<body><p><a href="${esc(appUrl)}">${esc(title)}</a></p></body>
</html>`);
}

// updates(공식 공지)와 news(기사) 두 탭에서 글을 찾아요
async function findItem(id) {
  const [updates, news] = await Promise.all([loadSheet('updates'), loadSheet('news')]);
  const notice = updates.find(r => r.update_id === id);
  if (notice) return { ...notice, kind: 'notice' };
  const article = news.find(r => r.news_id === id);
  return article ? { ...article, kind: 'news' } : null;
}

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}
