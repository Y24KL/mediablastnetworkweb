<?php
// A story from the Business Centre, written into the page by the server so search engines and link previews can read it.
// The page itself is article.html. If the database cannot be reached, that page loads the story in the browser instead.
require __DIR__ . '/stories.inc.php';
header('Content-Type: text/html; charset=utf-8');
$page = (string) file_get_contents(__DIR__ . '/article.html');
$id = isset($_GET['id']) && is_string($_GET['id']) && preg_match('/^\d{1,18}$/', $_GET['id']) ? $_GET['id'] : '';
$list = mb_stories();
$story = null;
foreach ((array) $list as $s) { if ((string) $s['id'] === $id) { $story = $s; break; } }
if ($list === null) { http_response_code(503); header('Retry-After: 300'); echo $page; exit; }
if ($story === null) { http_response_code(404); echo $page; exit; }

// An edited built-in story keeps its own address.
if (isset($story['page']) && preg_match('/^[\w-]+\.html$/', (string) $story['page'])) { header('Location: /' . $story['page'], true, 301); exit; }
$url = MB_SITE . '/story.php?id=' . $id;
$title = (string) $story['title'];
$about = mb_summary($story);
$paid = mb_paid($story);
$picture = mb_link($story['imageUrl'] ?? '');
$share = $picture !== '' ? $picture : MB_SITE . '/assets/img/og.jpg';
$at = (string) $story['publishedAt'];
$ld = array(
  '@context' => 'https://schema.org', '@type' => $paid ? 'AdvertiserContentArticle' : 'NewsArticle', 'headline' => $title, 'description' => $about, 'datePublished' => $at, 'mainEntityOfPage' => $url, 'image' => array($share),
  'author' => empty($story['author']) ? array('@type' => 'Organization', 'name' => 'Mediablast Newsroom') : array('@type' => 'Person', 'name' => (string) $story['author']),
  'publisher' => array('@type' => 'Organization', 'name' => 'Mediablast Network', 'logo' => array('@type' => 'ImageObject', 'url' => MB_SITE . '/assets/img/icon-512.png')),
);
$date = date_create($at);
$day = $date ? $date->setTimezone(new DateTimeZone('Africa/Lagos'))->format('j F Y') : '';
$meta = ($paid ? '<span class="sponsored">Sponsored</span><a href="disclosure.html">What this means</a> ' : mb_e(mb_section($story)) . ', ') . $day . (empty($story['author']) ? '' : '. By ' . mb_e($story['author']));
$swap = array(
  '<title>Story | Mediablast Network</title>' => '<title>' . mb_e($title) . ' | Mediablast Network</title>',
  '<meta name="robots" content="noindex">' => '<link rel="canonical" href="' . mb_e($url) . '">',
  '<meta name="description" content="A story from the Mediablast Network newsroom.">' => '<meta name="description" content="' . mb_e($about) . '">',
  '<meta property="og:description" content="A story from the Mediablast Network newsroom.">' => '<meta property="og:description" content="' . mb_e($about) . '">',
  '<meta property="og:title" content="Story | Mediablast Network">' => '<meta property="og:title" content="' . mb_e($title) . '">',
  '<meta property="og:type" content="website">' => '<meta property="og:type" content="article">',
  '<meta property="og:url" content="' . MB_SITE . '/article.html">' => '<meta property="og:url" content="' . mb_e($url) . '">',
  '<meta property="og:image" content="' . MB_SITE . '/assets/img/og.jpg">' => '<meta property="og:image" content="' . mb_e($share) . '">',
  '</head>' => '<script type="application/ld+json" data-story>' . json_encode($ld, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP) . "</script>\n</head>",
  '<h1 id="story-title">Loading the story</h1>' => '<h1 id="story-title">' . mb_e($title) . '</h1>',
  '<p class="story-meta" id="story-meta"></p>' => '<p class="story-meta" id="story-meta">' . $meta . '</p>',
  '<div class="wrap story-pic" id="story-pic" hidden></div>' => $picture === '' ? '<div class="wrap story-pic" id="story-pic" hidden></div>' : '<div class="wrap story-pic" id="story-pic"><img src="' . mb_e($picture) . '" alt=""></div>',
  '<div class="wrap-text prose" id="story-body"></div>' => '<div class="wrap-text prose" id="story-body">' . mb_prose($story['body'], $paid) . '</div>',
);
header('Cache-Control: public, max-age=60');
echo strtr($page, $swap);
