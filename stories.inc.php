<?php
// Shared by story.php and stories-sitemap.php. Reads published stories with the same public key the website uses.
define('MB_SITE', 'https://mediablastnetwork.com');
function mb_e($s) { return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function mb_link($u) { $u = trim((string) $u); return preg_match('~^https?://[^\s"<>]+$~i', $u) ? $u : ''; }
function mb_section($s) { $c = trim((string) ($s['category'] ?? '')); return $c === '' ? 'General' : ucfirst($c); }
function mb_paid($s) { return strtolower(trim((string) ($s['category'] ?? ''))) === 'sponsored'; }

/** Every published story, newest first, or null when the database cannot be reached. */
function mb_stories() {
  $config = (string) @file_get_contents(__DIR__ . '/js/config.js');
  if (!preg_match("/SUPABASE_URL:\s*'([^']+)'/", $config, $u) || !preg_match("/SUPABASE_ANON_KEY:\s*'([^']+)'/", $config, $k)) return null;
  $api = getenv('MB_TEST_API') ?: $u[1];
  $keep = sys_get_temp_dir() . '/mbn-stories-' . md5(__DIR__ . $api) . '.json';
  if (is_file($keep) && time() - filemtime($keep) < 60) { $d = json_decode((string) file_get_contents($keep), true); if (is_array($d)) return $d; }
  $head = array('Content-Type: application/json', 'apikey: ' . $k[1], 'Authorization: Bearer ' . $k[1]);
  $text = false;
  if (function_exists('curl_init')) {
    $c = curl_init($api . '/rest/v1/rpc/site');
    curl_setopt_array($c, array(CURLOPT_POST => true, CURLOPT_POSTFIELDS => '{}', CURLOPT_HTTPHEADER => $head, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8));
    $text = curl_exec($c);
    if (curl_getinfo($c, CURLINFO_HTTP_CODE) !== 200) $text = false;
  } else {
    $text = @file_get_contents($api . '/rest/v1/rpc/site', false, stream_context_create(array('http' => array('method' => 'POST', 'header' => implode("\r\n", $head), 'content' => '{}', 'timeout' => 8))));
  }
  $d = $text === false ? null : json_decode($text, true);
  if (!is_array($d)) { // An older copy is better than nothing.
    $old = is_file($keep) ? json_decode((string) file_get_contents($keep), true) : null;
    return is_array($old) ? $old : null;
  }
  $out = array_values(array_filter((array) ($d['news'] ?? array()), function ($s) { return empty($s['hidden']) && !empty($s['title']) && !empty($s['body']) && isset($s['id'], $s['publishedAt']); }));
  @file_put_contents($keep, json_encode($out), LOCK_EX);
  return $out;
}

// The same rules as assets/js/prose.js.
function mb_runs($text, $paid) {
  $out = ''; $at = 0;
  preg_match_all('~\[([^\]\n]+)\]\((https?://[^\s)]+|[\w-]+\.html(?:[?#][^\s)]*)?)\)~', $text, $all, PREG_SET_ORDER | PREG_OFFSET_CAPTURE);
  foreach ($all as $m) {
    $out .= mb_e(substr($text, $at, $m[0][1] - $at)) . '<a href="' . mb_e($m[2][0]) . '" rel="' . ($paid ? 'sponsored nofollow noopener' : 'noopener') . '">' . mb_e($m[1][0]) . '</a>';
    $at = $m[0][1] + strlen($m[0][0]);
  }
  return $out . mb_e(substr($text, $at));
}
function mb_prose($body, $paid = false) {
  $html = '';
  foreach (preg_split('/\n\s*\n/', str_replace("\r", '', (string) $body)) as $b) {
    $b = trim($b);
    if ($b === '') continue;
    if (strpos($b, '## ') === 0) { $two = explode("\n", $b, 2); $html .= '<h2>' . mb_e(trim(substr($two[0], 3))) . '</h2>' . (isset($two[1]) ? mb_prose($two[1], $paid) : ''); continue; }
    $lines = array_map('trim', explode("\n", $b));
    $isList = !array_filter($lines, function ($l) { return strpos($l, '- ') !== 0; });
    $html .= $isList ? '<ul>' . implode('', array_map(function ($l) use ($paid) { return '<li>' . mb_runs(substr($l, 2), $paid) . '</li>'; }, $lines)) . '</ul>' : '<p>' . mb_runs($b, $paid) . '</p>';
  }
  return $html;
}
function mb_summary($s) {
  $t = trim((string) ($s['summary'] ?? ''));
  if ($t === '' && preg_match('~<p>(.*?)</p>~s', mb_prose($s['body']), $m)) $t = html_entity_decode(strip_tags($m[1]), ENT_QUOTES, 'UTF-8');
  $t = trim((string) preg_replace('/\s+/u', ' ', $t));
  if (preg_match('/^.{156}/us', $t)) $t = preg_replace('/^(.{1,155})\s.*$/us', '$1', $t) . '…';
  return $t;
}
