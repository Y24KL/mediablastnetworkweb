<?php
// Tells search engines about every story published in the Business Centre. Paid stories are left out of the news part.
require __DIR__ . '/stories.inc.php';
$list = mb_stories();
if ($list === null) { http_response_code(503); header('Retry-After: 300'); exit; }
header('Content-Type: application/xml; charset=utf-8');
echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">' . "\n";
echo '  <url><loc>' . MB_SITE . "/news.html</loc></url>\n";
foreach ($list as $s) {
  if (!empty($s['page'])) continue; // already in sitemap.xml
  $at = strtotime((string) $s['publishedAt']);
  echo '  <url><loc>' . MB_SITE . '/story.php?id=' . rawurlencode((string) $s['id']) . '</loc>' . ($at ? '<lastmod>' . date('c', $at) . '</lastmod>' : '');
  if ($at && time() - $at < 172800 && !mb_paid($s)) echo '<news:news><news:publication><news:name>Mediablast Network</news:name><news:language>en</news:language></news:publication><news:publication_date>' . date('c', $at) . '</news:publication_date><news:title>' . mb_e($s['title']) . '</news:title></news:news>';
  echo "</url>\n";
}
echo "</urlset>\n";
