<?php
// MTP Games — Standalone XAMPP (PHP + MySQL) Demo Portal
// Connects directly to the `mtp_games` database imported via phpMyAdmin.
// Setup:
//   1. Copy this file to: C:\Users\thari\xampp\htdocs\mtp-games\index.php
//   2. Start Apache + MySQL in XAMPP Control Panel
//   3. Make sure `mtp_games_mysql.sql` is imported in http://localhost/phpmyadmin
//   4. Open: http://localhost/mtp-games/

mysqli_report(MYSQLI_REPORT_OFF);

$dbHost = '127.0.0.1';
$dbUser = 'root';
$dbPass = '';
$dbName = 'mtp_games';

$conn = @new mysqli($dbHost, $dbUser, $dbPass, $dbName);
if ($conn->connect_errno) {
    http_response_code(500);
    echo '<!doctype html><html><body style="font-family:sans-serif;background:#0b0c12;color:#f4f4f5;padding:40px;">';
    echo '<h1>MTP Games — XAMPP Database Connection Needed</h1>';
    echo '<p>Could not connect to MySQL database <b>mtp_games</b>: ' . htmlspecialchars($conn->connect_error, ENT_QUOTES, 'UTF-8') . '</p>';
    echo '<ol><li>Start <b>MySQL</b> in XAMPP Control Panel.</li><li>Import <b>mtp_games_mysql.sql</b> in <a style="color:#60a5fa" href="http://localhost/phpmyadmin">phpMyAdmin</a>.</li><li>Refresh this page.</li></ol>';
    echo '</body></html>';
    exit;
}
$conn->set_charset('utf8mb4');

function h($v): string {
    return htmlspecialchars((string)($v ?? ''), ENT_QUOTES, 'UTF-8');
}

$flash = '';
$flashType = 'ok';

// Handle Add Game (CRUD demo)
if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($_POST['action'] ?? '') === 'add_game') {
    $title = trim($_POST['title'] ?? '');
    $subtitle = trim($_POST['subtitle'] ?? 'Featured Release');
    $genre = trim($_POST['genre'] ?? 'Action');
    $developer = trim($_POST['developer'] ?? 'Independent Studio');
    $publisher = trim($_POST['publisher'] ?? $developer);
    $priceUsd = max(0, (float)($_POST['price_usd'] ?? 0));
    $priceCents = (int)round($priceUsd * 100);
    $isFree = $priceCents === 0 ? 1 : 0;
    $isFeatured = isset($_POST['is_featured']) ? 1 : 0;
    $officialUrl = trim($_POST['official_store_url'] ?? 'https://store.steampowered.com/');
    if (!preg_match('#^https?://#i', $officialUrl)) {
        $officialUrl = 'https://store.steampowered.com/';
    }

    if (strlen($title) < 2) {
        $flash = 'Please enter a valid game title.';
        $flashType = 'err';
    } else {
        $slugBase = strtolower(trim(preg_replace('/[^a-zA-Z0-9]+/', '-', $title), '-'));
        $slug = ($slugBase ?: 'game') . '-' . time();
        $desc = 'Added via the MTP Games XAMPP PHP/MySQL portal.';
        $release = date('Y-m-d');
        $platforms = '["Windows"]';
        $tags = '["Action","PC"]';
        $languages = '["English"]';
        $emptyJson = '{}';
        $emptyArr = '[]';
        $emptyStr = '';
        $license = $isFree ? 'Free-to-Play' : 'Commercial';
        $version = '1.0.0';

        $stmt = $conn->prepare(
            "INSERT INTO games (slug, title, subtitle, description, genre, tags, developer, publisher, release_date, platforms, rating, review_count, price_cents, discount_percent, is_free, is_featured, size_gb, languages, min_specs, rec_specs, cover_art, hero_banner, screenshots, trailer_url, browser_game_url, download_package_url, official_store_url, store_links, distribution_license, version, download_count)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 4.5, 1, ?, 0, ?, ?, 15.0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)"
        );
        if ($stmt) {
            $stmt->bind_param(
                'ssssssssssiiisssssssssssss',
                $slug, $title, $subtitle, $desc, $genre, $tags, $developer, $publisher, $release, $platforms,
                $priceCents, $isFree, $isFeatured,
                $languages, $emptyJson, $emptyJson, $emptyStr, $emptyStr, $emptyArr, $emptyStr, $emptyStr, $emptyStr,
                $officialUrl, $emptyArr, $license, $version
            );
            if ($stmt->execute()) {
                $flash = 'Added "' . $title . '" to MySQL table `games`! Refresh phpMyAdmin to see it.';
            } else {
                $flash = 'Insert error: ' . $stmt->error;
                $flashType = 'err';
            }
            $stmt->close();
        }
    }
}

// Handle Delete Game
if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($_POST['action'] ?? '') === 'delete_game') {
    $delId = (int)($_POST['game_id'] ?? 0);
    if ($delId > 0) {
        $stmt = $conn->prepare('DELETE FROM games WHERE id = ?');
        if ($stmt) {
            $stmt->bind_param('i', $delId);
            if ($stmt->execute()) {
                $flash = 'Deleted game #' . $delId . ' from MySQL.';
            }
            $stmt->close();
        }
    }
}

$tab = $_GET['tab'] ?? 'games';
$search = trim($_GET['q'] ?? '');

// Table counts
$tables = [
    'games', 'users', 'user_library', 'wishlist', 'reviews',
    'chat_rooms', 'chat_messages', 'call_history', 'friendships',
    'news_articles', 'gaming_events', 'achievements', 'user_achievements',
    'support_tickets', 'audit_logs', 'system_config',
];
$counts = [];
foreach ($tables as $t) {
    $res = $conn->query("SELECT COUNT(*) AS c FROM `$t`");
    $counts[$t] = $res ? (int)($res->fetch_assoc()['c'] ?? 0) : 0;
}

// Fetch games
$games = [];
if ($search !== '') {
    $like = '%' . $search . '%';
    $stmt = $conn->prepare('SELECT id, title, subtitle, genre, developer, price_cents, is_free, is_featured, rating, official_store_url, download_count FROM games WHERE title LIKE ? OR genre LIKE ? OR developer LIKE ? ORDER BY is_featured DESC, id DESC');
    $stmt->bind_param('sss', $like, $like, $like);
    $stmt->execute();
    $res = $stmt->get_result();
    while ($row = $res->fetch_assoc()) $games[] = $row;
    $stmt->close();
} else {
    $res = $conn->query('SELECT id, title, subtitle, genre, developer, price_cents, is_free, is_featured, rating, official_store_url, download_count FROM games ORDER BY is_featured DESC, id DESC');
    if ($res) while ($row = $res->fetch_assoc()) $games[] = $row;
}

// Helper for secondary tabs
function fetchAll(mysqli $conn, string $sql): array {
    $out = [];
    $res = $conn->query($sql);
    if ($res) while ($row = $res->fetch_assoc()) $out[] = $row;
    return $out;
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>MTP Games — XAMPP (PHP + MySQL) Portal</title>
  <style>
    :root { --bg:#09090f; --card:#12131d; --line:#23253a; --ink:#f4f4f5; --muted:#9ca3af; --accent:#7c3aed; --green:#10b981; --amber:#f59e0b; --red:#ef4444; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif; background:var(--bg); color:var(--ink); }
    a { color:#a78bfa; text-decoration:none; }
    header { background:#0d0e17; border-bottom:1px solid var(--line); padding:14px 24px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; position:sticky; top:0; z-index:10; }
    .brand { font-size:20px; font-weight:800; letter-spacing:-0.02em; }
    .brand span { color:var(--accent); }
    nav { display:flex; flex-wrap:wrap; gap:8px; }
    nav a { padding:7px 13px; border-radius:8px; font-size:13px; font-weight:600; color:var(--muted); border:1px solid transparent; }
    nav a.active, nav a:hover { color:#fff; background:#1b1d2e; border-color:var(--line); }
    main { max-width:1160px; margin:0 auto; padding:24px 20px 60px; }
    .stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:12px; margin-bottom:22px; }
    .stat { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:14px 16px; }
    .stat .label { font-size:12px; color:var(--muted); text-transform:uppercase; letter-spacing:.04em; }
    .stat .num { font-size:26px; font-weight:800; margin-top:4px; }
    .card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:18px; margin-bottom:18px; }
    h2 { margin:0 0 12px; font-size:17px; }
    .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(270px,1fr)); gap:14px; }
    .game { background:#0c0d16; border:1px solid var(--line); border-radius:12px; padding:14px; display:flex; flex-direction:column; gap:8px; }
    .badge { display:inline-block; padding:2px 8px; border-radius:6px; font-size:11px; font-weight:700; background:rgba(124,58,237,.2); color:#c4b5fd; }
    .badge.feat { background:rgba(16,185,129,.18); color:#6ee7b7; }
    .badge.free { background:rgba(245,158,11,.18); color:#fcd34d; }
    .row { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
    input, select, button { font:inherit; }
    input[type=text], input[type=number], input[type=url], select {
      background:#09090f; color:#fff; border:1px solid var(--line); border-radius:8px; padding:8px 10px; font-size:13px;
    }
    .btn { background:var(--accent); color:#fff; border:0; border-radius:8px; padding:8px 14px; font-size:13px; font-weight:600; cursor:pointer; }
    .btn.danger { background:rgba(239,68,68,.18); color:#fca5a5; border:1px solid rgba(239,68,68,.35); padding:5px 10px; font-size:12px; }
    .btn.sec { background:#1b1d2e; border:1px solid var(--line); }
    table { width:100%; border-collapse:collapse; font-size:13px; }
    th, td { text-align:left; padding:10px 8px; border-bottom:1px solid var(--line); }
    th { color:var(--muted); font-size:12px; text-transform:uppercase; }
    .flash { padding:10px 14px; border-radius:10px; margin-bottom:16px; font-size:13px; background:rgba(16,185,129,.15); border:1px solid rgba(16,185,129,.35); color:#a7f3d0; }
    .flash.err { background:rgba(239,68,68,.15); border-color:rgba(239,68,68,.35); color:#fecaca; }
    .muted { color:var(--muted); font-size:12px; }
  </style>
</head>
<body>
  <header>
    <div class="brand">MTP <span>Games</span> <small class="muted" style="font-weight:500;">· XAMPP PHP + MySQL</small></div>
    <nav>
      <a href="?tab=games" class="<?= $tab==='games'?'active':'' ?>">Storefront (<?= $counts['games'] ?>)</a>
      <a href="?tab=library" class="<?= $tab==='library'?'active':'' ?>">Library &amp; Wishlist</a>
      <a href="?tab=community" class="<?= $tab==='community'?'active':'' ?>">News, Events &amp; Reviews</a>
      <a href="?tab=comms" class="<?= $tab==='comms'?'active':'' ?>">Chat &amp; Support</a>
      <a href="?tab=admin" class="<?= $tab==='admin'?'active':'' ?>">Admin DB (16 Tables)</a>
      <a href="http://localhost/phpmyadmin" target="_blank">phpMyAdmin ↗</a>
    </nav>
  </header>

  <main>
    <?php if ($flash): ?>
      <div class="flash <?= $flashType === 'err' ? 'err' : '' ?>"><?= h($flash) ?></div>
    <?php endif; ?>

    <div class="stats">
      <div class="stat"><div class="label">Games</div><div class="num"><?= $counts['games'] ?></div></div>
      <div class="stat"><div class="label">Users</div><div class="num"><?= $counts['users'] ?></div></div>
      <div class="stat"><div class="label">Reviews</div><div class="num"><?= $counts['reviews'] ?></div></div>
      <div class="stat"><div class="label">Chat Messages</div><div class="num"><?= $counts['chat_messages'] ?></div></div>
      <div class="stat"><div class="label">MySQL Tables</div><div class="num">16</div></div>
    </div>

    <?php if ($tab === 'games'): ?>
      <div class="card">
        <div class="row" style="justify-content:space-between;margin-bottom:12px;">
          <h2 style="margin:0;">Game Catalogue (MySQL `games`)</h2>
          <form method="get" class="row">
            <input type="hidden" name="tab" value="games" />
            <input type="text" name="q" value="<?= h($search) ?>" placeholder="Search title, genre, studio..." />
            <button class="btn" type="submit">Search</button>
            <?php if ($search): ?><a class="btn sec" href="?tab=games">Reset</a><?php endif; ?>
          </form>
        </div>
        <div class="grid">
          <?php foreach ($games as $g): ?>
            <div class="game">
              <div class="row">
                <span class="badge"><?= h($g['genre']) ?></span>
                <?php if ($g['is_featured']): ?><span class="badge feat">Featured</span><?php endif; ?>
                <?php if ($g['is_free'] || (int)$g['price_cents'] === 0): ?>
                  <span class="badge free">Free</span>
                <?php else: ?>
                  <span class="badge">$<?= number_format(((int)$g['price_cents']) / 100, 2) ?></span>
                <?php endif; ?>
              </div>
              <div style="font-size:16px;font-weight:700;"><?= h($g['title']) ?></div>
              <div class="muted"><?= h($g['subtitle']) ?></div>
              <div class="muted">Studio: <?= h($g['developer']) ?> · Rating: <?= h($g['rating']) ?>/5</div>
              <div class="row" style="margin-top:auto;justify-content:space-between;padding-top:6px;">
                <a href="<?= h($g['official_store_url']) ?>" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:600;">Official Store ↗</a>
                <form method="post" onsubmit="return confirm('Delete this game from MySQL?');">
                  <input type="hidden" name="action" value="delete_game" />
                  <input type="hidden" name="game_id" value="<?= (int)$g['id'] ?>" />
                  <button class="btn danger" type="submit">Delete</button>
                </form>
              </div>
            </div>
          <?php endforeach; ?>
        </div>
      </div>

    <?php elseif ($tab === 'library'): ?>
      <?php
        $lib = fetchAll($conn, 'SELECT u.display_name, g.title, l.status, l.playtime_minutes FROM user_library l JOIN users u ON u.id=l.user_id JOIN games g ON g.id=l.game_id');
        $wish = fetchAll($conn, 'SELECT u.display_name, g.title, w.added_at FROM wishlist w JOIN users u ON u.id=w.user_id JOIN games g ON g.id=w.game_id');
      ?>
      <div class="card">
        <h2>User Library (`user_library`)</h2>
        <table><tr><th>User</th><th>Game</th><th>Status</th><th>Playtime (min)</th></tr>
        <?php foreach ($lib as $r): ?><tr><td><?= h($r['display_name']) ?></td><td><?= h($r['title']) ?></td><td><?= h($r['status']) ?></td><td><?= h($r['playtime_minutes']) ?></td></tr><?php endforeach; ?>
        </table>
      </div>
      <div class="card">
        <h2>Wishlist (`wishlist`)</h2>
        <table><tr><th>User</th><th>Game</th><th>Added At</th></tr>
        <?php foreach ($wish as $r): ?><tr><td><?= h($r['display_name']) ?></td><td><?= h($r['title']) ?></td><td><?= h($r['added_at']) ?></td></tr><?php endforeach; ?>
        </table>
      </div>

    <?php elseif ($tab === 'community'): ?>
      <?php
        $news = fetchAll($conn, 'SELECT title, category, author, published_at, summary FROM news_articles ORDER BY id DESC');
        $events = fetchAll($conn, 'SELECT title, game_title, event_type, start_date, prize_pool, status FROM gaming_events ORDER BY id DESC');
        $revs = fetchAll($conn, 'SELECT g.title AS game_title, r.author_name, r.rating, r.title, r.body FROM reviews r JOIN games g ON g.id=r.game_id ORDER BY r.id DESC');
      ?>
      <div class="card"><h2>Reviews (`reviews`)</h2><table><tr><th>Game</th><th>Author</th><th>Rating</th><th>Title</th><th>Comment</th></tr><?php foreach ($revs as $r): ?><tr><td><?= h($r['game_title']) ?></td><td><?= h($r['author_name']) ?></td><td><?= h($r['rating']) ?>/5</td><td><?= h($r['title']) ?></td><td><?= h($r['body']) ?></td></tr><?php endforeach; ?></table></div>
      <div class="card"><h2>News (`news_articles`)</h2><table><tr><th>Title</th><th>Category</th><th>Author</th><th>Date</th></tr><?php foreach ($news as $n): ?><tr><td><?= h($n['title']) ?></td><td><?= h($n['category']) ?></td><td><?= h($n['author']) ?></td><td><?= h($n['published_at']) ?></td></tr><?php endforeach; ?></table></div>
      <div class="card"><h2>Events (`gaming_events`)</h2><table><tr><th>Title</th><th>Game</th><th>Type</th><th>Prize</th><th>Status</th></tr><?php foreach ($events as $e): ?><tr><td><?= h($e['title']) ?></td><td><?= h($e['game_title']) ?></td><td><?= h($e['event_type']) ?></td><td><?= h($e['prize_pool']) ?></td><td><?= h($e['status']) ?></td></tr><?php endforeach; ?></table></div>

    <?php elseif ($tab === 'comms'): ?>
      <?php
        $msgs = fetchAll($conn, 'SELECT c.name AS room, m.sender_name, m.content, m.created_at FROM chat_messages m JOIN chat_rooms c ON c.id=m.room_id ORDER BY m.id DESC');
        $tickets = fetchAll($conn, 'SELECT user_email, category, subject, status, created_at FROM support_tickets ORDER BY id DESC');
      ?>
      <div class="card"><h2>Chat Messages (`chat_messages`)</h2><table><tr><th>Room</th><th>Sender</th><th>Message</th><th>Time</th></tr><?php foreach ($msgs as $m): ?><tr><td><?= h($m['room']) ?></td><td><?= h($m['sender_name']) ?></td><td><?= h($m['content']) ?></td><td><?= h($m['created_at']) ?></td></tr><?php endforeach; ?></table></div>
      <div class="card"><h2>Support Tickets (`support_tickets`)</h2><table><tr><th>Email</th><th>Category</th><th>Subject</th><th>Status</th></tr><?php foreach ($tickets as $tk): ?><tr><td><?= h($tk['user_email']) ?></td><td><?= h($tk['category']) ?></td><td><?= h($tk['subject']) ?></td><td><?= h($tk['status']) ?></td></tr><?php endforeach; ?></table></div>

    <?php elseif ($tab === 'admin'): ?>
      <div class="card">
        <h2>Add Game to MySQL (`games`)</h2>
        <form method="post" class="row" style="gap:10px;">
          <input type="hidden" name="action" value="add_game" />
          <input type="text" name="title" placeholder="Game Title *" required />
          <input type="text" name="subtitle" placeholder="Subtitle" />
          <input type="text" name="genre" placeholder="Genre (e.g. Action)" value="Action" />
          <input type="text" name="developer" placeholder="Developer / Studio" />
          <input type="number" step="0.01" min="0" name="price_usd" placeholder="Price USD (0=Free)" value="0" style="width:140px;" />
          <input type="url" name="official_store_url" placeholder="https://store.steampowered.com/..." style="min-width:220px;" />
          <label class="muted"><input type="checkbox" name="is_featured" /> Featured</label>
          <button class="btn" type="submit">Add Game</button>
        </form>
      </div>
      <div class="card">
        <h2>All 16 Tables in `mtp_games`</h2>
        <table><tr><th>Table Name</th><th>Rows</th></tr>
        <?php foreach ($counts as $t => $c): ?><tr><td><?= h($t) ?></td><td><?= $c ?></td></tr><?php endforeach; ?>
        </table>
      </div>
    <?php endif; ?>
  </main>
</body>
</html>
