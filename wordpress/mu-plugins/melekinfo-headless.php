<?php
/**
 * Plugin Name: MelekInfo Headless
 * Description: Menjadikan WordPress ini CMS headless untuk frontend Astro MelekInfo: link mengarah ke frontend, pratinjau draf, refresh cache otomatis, dan pengamanan dasar.
 * Version: 1.0.0
 *
 * Konfigurasi lewat konstanta di wp-config.php (di Docker: WORDPRESS_CONFIG_EXTRA):
 *   MELEKINFO_FRONTEND_URL      https://melekinfo.com
 *   MELEKINFO_REVALIDATE_URL    http://app:4321/api/revalidate
 *   MELEKINFO_REVALIDATE_SECRET string acak, sama dengan REVALIDATE_SECRET di frontend
 *   MELEKINFO_PREVIEW_SECRET    string acak, sama dengan PREVIEW_SECRET di frontend
 */

if (!defined('ABSPATH')) {
	exit;
}

function melekinfo_frontend_url(string $path = '/'): string {
	$base = defined('MELEKINFO_FRONTEND_URL') ? MELEKINFO_FRONTEND_URL : 'https://melekinfo.com';
	return rtrim($base, '/') . '/' . ltrim($path, '/');
}

/** Path relatif terhadap home_url WordPress, mis. "https://cms.x/tekno/a/" → "/tekno/a/". */
function melekinfo_relative(string $url): string {
	$home = untrailingslashit(home_url());
	return str_starts_with($url, $home) ? substr($url, strlen($home)) : (string) wp_parse_url($url, PHP_URL_PATH);
}

// ---------------------------------------------------------------------------
// 1. Struktur URL sama dengan frontend: /kategori/slug-artikel/
// ---------------------------------------------------------------------------
add_action('init', function () {
	if (get_option('permalink_structure') !== '/%category%/%postname%/') {
		update_option('permalink_structure', '/%category%/%postname%/');
		flush_rewrite_rules(false);
	}
});

// Kategori utama artikel = kategori pertama (urut nama) selain "Uncategorized", sama dengan
// aturan di frontend (src/lib/content.ts). Subkategori tidak membuat URL bertingkat.
function melekinfo_primary_category_slug(WP_Post $post): string {
	foreach (get_the_category($post->ID) as $cat) {
		if ($cat->term_id !== (int) get_option('default_category')) {
			return $cat->slug;
		}
	}
	return 'berita';
}
add_filter('pre_post_link', function ($permalink, $post) {
	return str_replace('%category%', melekinfo_primary_category_slug($post), $permalink);
}, 10, 2);

// Tombol "Lihat artikel" dan field `link` di REST API menunjuk ke frontend.
add_filter('post_link', fn($url) => melekinfo_frontend_url(melekinfo_relative($url)), 20);
add_filter('author_link', fn($url, $id, $nicename) => melekinfo_frontend_url("/penulis/{$nicename}/"), 20, 3);
add_filter('term_link', function ($url, $term, $taxonomy) {
	if ($taxonomy === 'category') {
		return melekinfo_frontend_url("/{$term->slug}/");
	}
	if ($taxonomy === 'post_tag') {
		return melekinfo_frontend_url("/tag/{$term->slug}/");
	}
	return $url;
}, 20, 3);

// ---------------------------------------------------------------------------
// 2. Menu kategori: urutan dan tampil/sembunyi diatur di Pos → Kategori
// ---------------------------------------------------------------------------
add_action('init', function () {
	register_term_meta('category', 'melekinfo_order', [
		'type' => 'integer',
		'single' => true,
		'default' => 0,
		'show_in_rest' => true,
		'sanitize_callback' => 'absint',
	]);
	register_term_meta('category', 'melekinfo_in_menu', [
		'type' => 'boolean',
		'single' => true,
		'default' => true,
		'show_in_rest' => true,
		'sanitize_callback' => 'rest_sanitize_boolean',
	]);
});

function melekinfo_category_fields(int $order, bool $in_menu, bool $table): void {
	wp_nonce_field('melekinfo_category', 'melekinfo_category_nonce');
	$order_input = sprintf('<input type="number" min="0" name="melekinfo_order" id="melekinfo_order" value="%d" style="width:6em">', $order);
	$menu_input = sprintf('<label><input type="checkbox" name="melekinfo_in_menu" value="1" %s> Tampilkan di menu navigasi situs</label>', checked($in_menu, true, false));
	$hint = '<p class="description">Angka kecil tampil lebih dulu di menu.</p>';
	if ($table) {
		printf('<tr class="form-field"><th scope="row"><label for="melekinfo_order">Urutan menu</label></th><td>%s%s</td></tr>', $order_input, $hint);
		printf('<tr class="form-field"><th scope="row">Menu</th><td>%s</td></tr>', $menu_input);
	} else {
		printf('<div class="form-field"><label for="melekinfo_order">Urutan menu</label>%s%s</div>', $order_input, $hint);
		printf('<div class="form-field">%s</div>', $menu_input);
	}
}
add_action('category_add_form_fields', fn() => melekinfo_category_fields(0, true, false));
add_action('category_edit_form_fields', fn($term) => melekinfo_category_fields(
	(int) get_term_meta($term->term_id, 'melekinfo_order', true),
	// Meta boolean tersimpan sebagai '' (false) atau '1'; bila belum ada, default-nya true.
	(bool) get_term_meta($term->term_id, 'melekinfo_in_menu', true),
	true
));

$melekinfo_save_category = function ($term_id) {
	if (!isset($_POST['melekinfo_category_nonce']) || !wp_verify_nonce($_POST['melekinfo_category_nonce'], 'melekinfo_category')) {
		return;
	}
	if (!current_user_can('manage_categories')) {
		return;
	}
	update_term_meta($term_id, 'melekinfo_order', absint($_POST['melekinfo_order'] ?? 0));
	update_term_meta($term_id, 'melekinfo_in_menu', empty($_POST['melekinfo_in_menu']) ? '0' : '1');
};
add_action('created_category', $melekinfo_save_category);
add_action('edited_category', $melekinfo_save_category);

// Kolom urutan dan status menu di daftar kategori.
add_filter('manage_edit-category_columns', fn($cols) => array_slice($cols, 0, 2, true) + ['melekinfo_menu' => 'Menu'] + array_slice($cols, 2, null, true));
add_filter('manage_category_custom_column', function ($out, $column, $term_id) {
	if ($column !== 'melekinfo_menu') {
		return $out;
	}
	if ($term_id === (int) get_option('default_category')) {
		return '<span style="color:#999">Tidak tampil (kategori bawaan)</span>';
	}
	$in_menu = (bool) get_term_meta($term_id, 'melekinfo_in_menu', true);
	return $in_menu ? '#' . (int) get_term_meta($term_id, 'melekinfo_order', true) : '<span style="color:#999">Disembunyikan</span>';
}, 10, 3);

// ---------------------------------------------------------------------------
// 2a. Topik pilihan: tag yang dicentang tampil di bar "Topik" di bawah header situs
// ---------------------------------------------------------------------------
add_action('init', function () {
	register_term_meta('post_tag', 'melekinfo_topic', [
		'type' => 'boolean',
		'single' => true,
		'default' => false,
		'show_in_rest' => true,
		'sanitize_callback' => 'rest_sanitize_boolean',
	]);
});

function melekinfo_topic_field(bool $checked, bool $table): void {
	wp_nonce_field('melekinfo_topic', 'melekinfo_topic_nonce');
	$input = sprintf('<label><input type="checkbox" name="melekinfo_topic" value="1" %s> Tampilkan sebagai Topik pilihan di bawah header situs</label>', checked($checked, true, false));
	$hint = '<p class="description">Untuk isu yang sedang berjalan (mis. "Gejolak Pasar"). Isi Deskripsi tag sebagai pengantar di halaman topik.</p>';
	if ($table) {
		printf('<tr class="form-field"><th scope="row">Topik pilihan</th><td>%s%s</td></tr>', $input, $hint);
	} else {
		printf('<div class="form-field">%s%s</div>', $input, $hint);
	}
}
add_action('post_tag_add_form_fields', fn() => melekinfo_topic_field(false, false));
add_action('post_tag_edit_form_fields', fn($term) => melekinfo_topic_field((bool) get_term_meta($term->term_id, 'melekinfo_topic', true), true));

$melekinfo_save_topic = function ($term_id) {
	if (!isset($_POST['melekinfo_topic_nonce']) || !wp_verify_nonce($_POST['melekinfo_topic_nonce'], 'melekinfo_topic')) {
		return;
	}
	if (!current_user_can('manage_categories')) {
		return;
	}
	update_term_meta($term_id, 'melekinfo_topic', empty($_POST['melekinfo_topic']) ? '0' : '1');
};
add_action('created_post_tag', $melekinfo_save_topic);
add_action('edited_post_tag', $melekinfo_save_topic);

add_filter('manage_edit-post_tag_columns', fn($cols) => array_slice($cols, 0, 2, true) + ['melekinfo_topic' => 'Topik'] + array_slice($cols, 2, null, true));
add_filter('manage_post_tag_custom_column', function ($out, $column, $term_id) {
	return $column === 'melekinfo_topic' && get_term_meta($term_id, 'melekinfo_topic', true) ? '★ Topik pilihan' : $out;
}, 10, 3);

// ---------------------------------------------------------------------------
// 2b. Penanda artikel: Advertorial (konten berbayar) dan Breaking news
// ---------------------------------------------------------------------------
add_action('init', function () {
	foreach (['melekinfo_sponsored', 'melekinfo_breaking'] as $key) {
		register_post_meta('post', $key, [
			'type' => 'boolean',
			'single' => true,
			'default' => false,
			'show_in_rest' => true,
			'auth_callback' => fn() => current_user_can('edit_posts'),
		]);
	}
});

add_action('add_meta_boxes_post', function () {
	add_meta_box('melekinfo_flags', 'Penanda artikel MelekInfo', function ($post) {
		wp_nonce_field('melekinfo_flags', 'melekinfo_flags_nonce');
		printf(
			'<p><label><input type="checkbox" name="melekinfo_sponsored" value="1" %s> <strong>Advertorial</strong> (konten berbayar / backlink)</label></p>'
			. '<p class="description" style="margin-top:-6px">Tampil label "Advertorial", link keluar diberi rel="sponsored", dan tidak masuk Google News. Wajib menurut Pedoman Media Siber.</p>'
			. '<p><label><input type="checkbox" name="melekinfo_breaking" value="1" %s> <strong>Breaking news</strong></label></p>'
			. '<p class="description" style="margin-top:-6px">Badge "Breaking" tampil selama 24 jam sejak terbit.</p>',
			checked((bool) get_post_meta($post->ID, 'melekinfo_sponsored', true), true, false),
			checked((bool) get_post_meta($post->ID, 'melekinfo_breaking', true), true, false)
		);
	}, 'post', 'side', 'high');
});

add_action('save_post_post', function ($post_id) {
	if (!isset($_POST['melekinfo_flags_nonce']) || !wp_verify_nonce($_POST['melekinfo_flags_nonce'], 'melekinfo_flags')) {
		return;
	}
	if (wp_is_post_autosave($post_id) || !current_user_can('edit_post', $post_id)) {
		return;
	}
	update_post_meta($post_id, 'melekinfo_sponsored', !empty($_POST['melekinfo_sponsored']));
	update_post_meta($post_id, 'melekinfo_breaking', !empty($_POST['melekinfo_breaking']));
});

// ---------------------------------------------------------------------------
// 2c. Penghitung views untuk "Terpopuler"
//     Frontend mengirim view lewat /api/view (server-ke-server, pakai secret).
//     Disimpan di tabel sendiri, satu baris per artikel per hari, dengan penambahan
//     atomik di SQL: view tidak hilang walau banyak pembaca membuka artikel bersamaan.
// ---------------------------------------------------------------------------
const MELEKINFO_VIEWS_DB_VERSION = '1';

function melekinfo_views_table(): string {
	global $wpdb;
	return $wpdb->prefix . 'melekinfo_views';
}

add_action('init', function () {
	if (get_option('melekinfo_views_db') === MELEKINFO_VIEWS_DB_VERSION) {
		return;
	}
	global $wpdb;
	require_once ABSPATH . 'wp-admin/includes/upgrade.php';
	$table = melekinfo_views_table();
	dbDelta("CREATE TABLE {$table} (
		post_id bigint(20) unsigned NOT NULL,
		day int(10) unsigned NOT NULL,
		views int(10) unsigned NOT NULL DEFAULT 0,
		PRIMARY KEY  (post_id,day),
		KEY day (day)
	) {$wpdb->get_charset_collate()};");

	// Pindahkan data dari versi lama (post meta per hari) bila ada.
	foreach (get_posts(['post_type' => 'post', 'post_status' => 'any', 'posts_per_page' => -1, 'fields' => 'ids', 'meta_key' => 'melekinfo_views_daily']) as $id) {
		foreach ((array) get_post_meta($id, 'melekinfo_views_daily', true) as $day => $n) {
			$wpdb->query($wpdb->prepare("INSERT INTO {$table} (post_id, day, views) VALUES (%d, %d, %d) ON DUPLICATE KEY UPDATE views = views + VALUES(views)", $id, (int) $day, (int) $n));
		}
		delete_post_meta($id, 'melekinfo_views_daily');
		delete_post_meta($id, 'melekinfo_views');
	}
	update_option('melekinfo_views_db', MELEKINFO_VIEWS_DB_VERSION);
});

// Artikel dihapus permanen → hapus juga datanya.
add_action('deleted_post', function ($post_id) {
	global $wpdb;
	$wpdb->delete(melekinfo_views_table(), ['post_id' => (int) $post_id], ['%d']);
});

function melekinfo_total_views(int $post_id): int {
	global $wpdb;
	return (int) $wpdb->get_var($wpdb->prepare('SELECT SUM(views) FROM ' . melekinfo_views_table() . ' WHERE post_id = %d', $post_id));
}

function melekinfo_secret_ok(WP_REST_Request $req): bool {
	$secret = defined('MELEKINFO_REVALIDATE_SECRET') ? MELEKINFO_REVALIDATE_SECRET : '';
	return $secret !== '' && hash_equals($secret, (string) $req->get_header('x-melekinfo-secret'));
}

add_action('rest_api_init', function () {
	register_rest_route('melekinfo/v1', '/view/(?P<id>\d+)', [
		'methods' => 'POST',
		'permission_callback' => 'melekinfo_secret_ok',
		'callback' => function (WP_REST_Request $req) {
			$id = (int) $req['id'];
			if (get_post_type($id) !== 'post' || get_post_status($id) !== 'publish') {
				return new WP_Error('not_found', 'Artikel tidak ditemukan', ['status' => 404]);
			}
			global $wpdb;
			// Satu query atomik: baris hari ini dibuat atau ditambah 1, tanpa baca-lalu-tulis.
			$wpdb->query($wpdb->prepare(
				'INSERT INTO ' . melekinfo_views_table() . ' (post_id, day, views) VALUES (%d, %d, 1) ON DUPLICATE KEY UPDATE views = views + 1',
				$id,
				(int) wp_date('Ymd')
			));
			return ['ok' => true];
		},
	]);

	// "Apakah artikel ini membantu?" → jumlah vote di post meta.
	register_rest_route('melekinfo/v1', '/feedback/(?P<id>\d+)', [
		'methods' => 'POST',
		'permission_callback' => 'melekinfo_secret_ok',
		'callback' => function (WP_REST_Request $req) {
			$id = (int) $req['id'];
			$vote = $req->get_param('vote') === 'down' ? 'down' : 'up';
			if (get_post_type($id) !== 'post' || get_post_status($id) !== 'publish') {
				return new WP_Error('not_found', 'Artikel tidak ditemukan', ['status' => 404]);
			}
			$key = "melekinfo_feedback_{$vote}";
			update_post_meta($id, $key, (int) get_post_meta($id, $key, true) + 1);
			return ['ok' => true];
		},
	]);

	register_rest_route('melekinfo/v1', '/popular', [
		'methods' => 'GET',
		'permission_callback' => '__return_true',
		'args' => [
			'days' => ['default' => 7, 'sanitize_callback' => 'absint'],
			'limit' => ['default' => 5, 'sanitize_callback' => 'absint'],
		],
		'callback' => function (WP_REST_Request $req) {
			$days = max(1, min(30, $req['days']));
			$limit = max(1, min(20, $req['limit']));
			// "7 hari" = hari ini + 6 hari sebelumnya, menurut zona waktu situs.
			$since = (int) wp_date('Ymd', time() - ($days - 1) * DAY_IN_SECONDS);
			global $wpdb;
			// Jumlah views dalam rentang waktu untuk SEMUA artikel (bukan hanya kandidat tertentu),
			// hanya artikel terbit, tanpa advertorial. Seri diurutkan oleh views terbaru.
			$rows = $wpdb->get_col($wpdb->prepare(
				'SELECT v.post_id
				FROM ' . melekinfo_views_table() . " v
				INNER JOIN {$wpdb->posts} p ON p.ID = v.post_id AND p.post_type = 'post' AND p.post_status = 'publish'
				LEFT JOIN {$wpdb->postmeta} s ON s.post_id = v.post_id AND s.meta_key = 'melekinfo_sponsored' AND s.meta_value = '1'
				WHERE v.day >= %d AND s.meta_id IS NULL
				GROUP BY v.post_id
				ORDER BY SUM(v.views) DESC, MAX(v.day) DESC, v.post_id DESC
				LIMIT %d",
				$since,
				$limit
			));
			return array_map('intval', $rows);
		},
	]);
});

// ---------------------------------------------------------------------------
// 2d. Notifikasi push: simpan langganan browser, picu kirim saat Breaking news terbit
// ---------------------------------------------------------------------------
const MELEKINFO_PUSH_OPTION = 'melekinfo_push_subscriptions';

add_action('rest_api_init', function () {
	// Tambah/hapus langganan (dipanggil frontend server-ke-server).
	register_rest_route('melekinfo/v1', '/push/subscriptions', [
		[
			'methods' => 'POST',
			'permission_callback' => 'melekinfo_secret_ok',
			'callback' => function (WP_REST_Request $req) {
				$sub = $req->get_json_params();
				$endpoint = (string) ($sub['endpoint'] ?? '');
				if (!preg_match('#^https://#', $endpoint) || empty($sub['keys']['p256dh']) || empty($sub['keys']['auth'])) {
					return new WP_Error('invalid', 'Langganan tidak valid', ['status' => 400]);
				}
				$all = get_option(MELEKINFO_PUSH_OPTION, []);
				$all[md5($endpoint)] = [
					'endpoint' => $endpoint,
					'keys' => ['p256dh' => (string) $sub['keys']['p256dh'], 'auth' => (string) $sub['keys']['auth']],
					'at' => time(),
				];
				update_option(MELEKINFO_PUSH_OPTION, $all, false);
				return ['ok' => true, 'total' => count($all)];
			},
		],
		[
			'methods' => 'GET',
			'permission_callback' => 'melekinfo_secret_ok',
			'callback' => fn() => array_values(get_option(MELEKINFO_PUSH_OPTION, [])),
		],
		[
			'methods' => 'DELETE',
			'permission_callback' => 'melekinfo_secret_ok',
			'callback' => function (WP_REST_Request $req) {
				$all = get_option(MELEKINFO_PUSH_OPTION, []);
				foreach ((array) ($req->get_json_params()['endpoints'] ?? []) as $endpoint) {
					unset($all[md5((string) $endpoint)]);
				}
				update_option(MELEKINFO_PUSH_OPTION, $all, false);
				return ['ok' => true, 'total' => count($all)];
			},
		],
	]);
});

// Setelah artikel (beserta meta-nya) tersimpan: kirim push sekali bila terbit + Breaking.
add_action('wp_after_insert_post', function ($post_id, $post) {
	if ($post->post_type !== 'post' || $post->post_status !== 'publish' || !defined('MELEKINFO_PUSH_URL')) {
		return;
	}
	if (!get_post_meta($post_id, 'melekinfo_breaking', true) || get_post_meta($post_id, 'melekinfo_pushed', true)) {
		return;
	}
	// Hanya berita segar; artikel lama yang baru dicentang Breaking tidak dikirim.
	if (time() - get_post_time('U', true, $post) > DAY_IN_SECONDS) {
		return;
	}
	update_post_meta($post_id, 'melekinfo_pushed', time());
	wp_remote_post(MELEKINFO_PUSH_URL, [
		'timeout' => 5,
		'headers' => [
			'Content-Type' => 'application/json',
			'X-Melekinfo-Secret' => defined('MELEKINFO_REVALIDATE_SECRET') ? MELEKINFO_REVALIDATE_SECRET : '',
		],
		'body' => wp_json_encode(['id' => $post_id]),
	]);
}, 20, 2);

// Kolom "Views" dan "Membantu" di daftar Pos, supaya redaksi tahu artikel mana yang disukai pembaca.
add_filter('manage_post_posts_columns', function ($cols) {
	$cols['melekinfo_views'] = 'Views';
	$cols['melekinfo_feedback'] = 'Membantu';
	return $cols;
});
add_action('manage_post_posts_custom_column', function ($column, $post_id) {
	if ($column === 'melekinfo_views') {
		echo number_format_i18n(melekinfo_total_views((int) $post_id));
	}
	if ($column === 'melekinfo_feedback') {
		$up = (int) get_post_meta($post_id, 'melekinfo_feedback_up', true);
		$down = (int) get_post_meta($post_id, 'melekinfo_feedback_down', true);
		if ($up + $down === 0) {
			echo '<span style="color:#999">—</span>';
			return;
		}
		printf('👍 %d · 👎 %d <span style="color:#999">(%d%%)</span>', $up, $down, round($up / ($up + $down) * 100));
	}
}, 10, 2);

// ---------------------------------------------------------------------------
// 2e. Foto profil penulis diunggah ke Media Library (Gravatar hanya cadangan)
// ---------------------------------------------------------------------------
function melekinfo_avatar_user_id($id_or_email): int {
	if (is_numeric($id_or_email)) {
		return (int) $id_or_email;
	}
	if ($id_or_email instanceof WP_User) {
		return $id_or_email->ID;
	}
	if ($id_or_email instanceof WP_Post) {
		return (int) $id_or_email->post_author;
	}
	if ($id_or_email instanceof WP_Comment) {
		return (int) $id_or_email->user_id;
	}
	if (is_string($id_or_email) && is_email($id_or_email)) {
		$user = get_user_by('email', $id_or_email);
		return $user ? $user->ID : 0;
	}
	return 0;
}

// Dipakai juga oleh REST API (avatar_urls), sehingga frontend otomatis memakai foto ini.
add_filter('pre_get_avatar_data', function ($args, $id_or_email) {
	$user_id = melekinfo_avatar_user_id($id_or_email);
	$attachment_id = $user_id ? (int) get_user_meta($user_id, 'melekinfo_avatar', true) : 0;
	$size = (int) ($args['size'] ?? 96);
	$url = $attachment_id ? wp_get_attachment_image_url($attachment_id, $size <= 150 ? 'thumbnail' : 'medium') : '';
	if ($url) {
		$args['url'] = $url;
		$args['found_avatar'] = true;
	}
	return $args;
}, 10, 2);

add_action('admin_enqueue_scripts', function ($hook) {
	if ($hook === 'profile.php' || $hook === 'user-edit.php') {
		wp_enqueue_media();
	}
});

add_filter('user_profile_picture_description', fn() => 'Ganti foto di bagian <strong>Foto profil</strong> di bawah.');

$melekinfo_avatar_field = function (WP_User $user) {
	$attachment_id = (int) get_user_meta($user->ID, 'melekinfo_avatar', true);
	$url = $attachment_id ? wp_get_attachment_image_url($attachment_id, 'thumbnail') : '';
	?>
	<h2>Foto profil</h2>
	<table class="form-table" role="presentation">
		<tr>
			<th scope="row">Foto</th>
			<td>
				<img id="melekinfo-avatar-preview" src="<?php echo esc_url($url); ?>" alt="" width="96" height="96"
					style="border-radius:50%;object-fit:cover;display:<?php echo $url ? 'block' : 'none'; ?>;margin-bottom:8px">
				<input type="hidden" name="melekinfo_avatar" id="melekinfo-avatar" value="<?php echo $attachment_id ?: ''; ?>">
				<button type="button" class="button" id="melekinfo-avatar-pick">Pilih foto</button>
				<button type="button" class="button-link-delete" id="melekinfo-avatar-remove" style="margin-left:8px;<?php echo $url ? '' : 'display:none'; ?>">Hapus foto</button>
				<p class="description">Foto persegi, minimal 200×200 piksel. Tampil di kotak penulis artikel dan halaman penulis. Klik <strong>Update Profile</strong> setelah memilih.</p>
			</td>
		</tr>
	</table>
	<script>
	(() => {
		const input = document.getElementById('melekinfo-avatar');
		const preview = document.getElementById('melekinfo-avatar-preview');
		const remove = document.getElementById('melekinfo-avatar-remove');
		let frame;
		document.getElementById('melekinfo-avatar-pick').addEventListener('click', () => {
			frame ??= wp.media({ title: 'Pilih foto profil', button: { text: 'Pakai foto ini' }, library: { type: 'image' }, multiple: false });
			frame.off('select').on('select', () => {
				const img = frame.state().get('selection').first().toJSON();
				input.value = img.id;
				preview.src = img.sizes?.thumbnail?.url ?? img.url;
				preview.style.display = 'block';
				remove.style.display = '';
			});
			frame.open();
		});
		remove.addEventListener('click', () => {
			input.value = '';
			preview.style.display = 'none';
			remove.style.display = 'none';
		});
	})();
	</script>
	<?php
};
add_action('show_user_profile', $melekinfo_avatar_field);
add_action('edit_user_profile', $melekinfo_avatar_field);

// Nonce formulir profil sudah diperiksa WordPress sebelum hook ini berjalan.
$melekinfo_save_avatar = function ($user_id) {
	if (!current_user_can('edit_user', $user_id) || !isset($_POST['melekinfo_avatar'])) {
		return;
	}
	$attachment_id = absint($_POST['melekinfo_avatar']);
	if ($attachment_id && wp_attachment_is_image($attachment_id)) {
		update_user_meta($user_id, 'melekinfo_avatar', $attachment_id);
	} else {
		delete_user_meta($user_id, 'melekinfo_avatar');
	}
};
add_action('personal_options_update', $melekinfo_save_avatar);
add_action('edit_user_profile_update', $melekinfo_save_avatar);

// ---------------------------------------------------------------------------
// 2f. Site Kit by Google: properti yang dihubungkan adalah frontend (melekinfo.com),
//     bukan alamat CMS. Tanpa ini Site Kit mendaftarkan dan membaca data cms.melekinfo.com.
// ---------------------------------------------------------------------------
add_filter('googlesitekit_site_url', fn() => melekinfo_frontend_url());

// ---------------------------------------------------------------------------
// 2g. Banner Iklan (afiliasi AccessTrade dll.): dikelola di wp-admin, tanpa deploy.
//     Frontend membaca /wp-json/melekinfo/v1/banners dan memakainya untuk slot iklan
//     yang tidak terisi AdSense. Status Terbit = aktif, Draf = nonaktif.
// ---------------------------------------------------------------------------
const MELEKINFO_BANNER_PLACEMENTS = [
	'leaderboard' => 'Atas halaman (banner lebar, mis. 960×368)',
	'sidebar' => 'Sidebar (persegi, mis. 600×500 atau 1080×1080)',
	'inArticle' => 'Di dalam artikel (mis. 1200×628)',
	'inFeed' => 'Di antara daftar artikel (mis. 1200×628)',
];

add_action('init', function () {
	register_post_type('melekinfo_banner', [
		'labels' => [
			'name' => 'Banner Iklan',
			'singular_name' => 'Banner Iklan',
			'add_new' => 'Tambah banner',
			'add_new_item' => 'Tambah banner iklan',
			'edit_item' => 'Ubah banner iklan',
			'all_items' => 'Semua banner',
			'not_found' => 'Belum ada banner.',
		],
		'public' => false,
		'show_ui' => true,
		'show_in_menu' => true,
		'menu_position' => 25,
		'menu_icon' => 'dashicons-megaphone',
		'supports' => ['title'],
		'capability_type' => 'post',
		'map_meta_cap' => true,
	]);
});

add_filter('enter_title_here', fn($text, $post) => $post->post_type === 'melekinfo_banner' ? 'Nama banner, mis. Traveloka 11.11 sidebar' : $text, 10, 2);

add_action('admin_enqueue_scripts', function () {
	$screen = get_current_screen();
	if ($screen && $screen->post_type === 'melekinfo_banner' && $screen->base === 'post') {
		wp_enqueue_media();
	}
});

add_action('add_meta_boxes_melekinfo_banner', function () {
	add_meta_box('melekinfo_banner', 'Isi banner', function ($post) {
		wp_nonce_field('melekinfo_banner', 'melekinfo_banner_nonce');
		$src = (string) get_post_meta($post->ID, 'melekinfo_banner_src', true);
		$href = (string) get_post_meta($post->ID, 'melekinfo_banner_href', true);
		$until = (string) get_post_meta($post->ID, 'melekinfo_banner_until', true);
		$placements = (array) (get_post_meta($post->ID, 'melekinfo_banner_placements', true) ?: []);
		?>
		<table class="form-table" role="presentation">
			<tr>
				<th scope="row"><label for="melekinfo-banner-src">Gambar</label></th>
				<td>
					<img id="melekinfo-banner-preview" src="<?php echo esc_url($src); ?>" alt=""
						style="max-width:480px;width:100%;height:auto;border-radius:6px;margin-bottom:8px;display:<?php echo $src ? 'block' : 'none'; ?>">
					<input type="url" class="large-text" name="melekinfo_banner_src" id="melekinfo-banner-src" value="<?php echo esc_attr($src); ?>" placeholder="https://images.accesstrade.co.id/...">
					<p><button type="button" class="button" id="melekinfo-banner-pick">Pilih dari Media Library</button></p>
					<p class="description">Tempel URL gambar banner dari AccessTrade (Campaign → BANNER → klik kanan gambar → Salin alamat gambar), atau unggah gambar sendiri.</p>
				</td>
			</tr>
			<tr>
				<th scope="row"><label for="melekinfo-banner-href">Link afiliasi</label></th>
				<td>
					<input type="url" class="large-text" name="melekinfo_banner_href" id="melekinfo-banner-href" value="<?php echo esc_attr($href); ?>" placeholder="https://atid.me/adv.php?rk=...">
					<p class="description">Link dari tombol GET LINK di AccessTrade. Pengunjung yang mengklik banner dibawa ke sini.</p>
				</td>
			</tr>
			<tr>
				<th scope="row">Posisi</th>
				<td>
					<?php foreach (MELEKINFO_BANNER_PLACEMENTS as $key => $label) : ?>
						<label style="display:block;margin-bottom:4px"><input type="checkbox" name="melekinfo_banner_placements[]" value="<?php echo esc_attr($key); ?>" <?php checked(in_array($key, $placements, true)); ?>> <?php echo esc_html($label); ?></label>
					<?php endforeach; ?>
					<p class="description">Pilih posisi yang cocok dengan bentuk gambar. Banner hanya tampil bila slot itu tidak terisi AdSense.</p>
				</td>
			</tr>
			<tr>
				<th scope="row"><label for="melekinfo-banner-until">Berlaku sampai</label></th>
				<td>
					<input type="date" name="melekinfo_banner_until" id="melekinfo-banner-until" value="<?php echo esc_attr($until); ?>">
					<p class="description">Untuk promo bertanggal (mis. 11.11). Setelah tanggal ini banner berhenti tampil sendiri. Kosongkan bila tidak ada batas.</p>
				</td>
			</tr>
		</table>
		<p class="description">Klik <strong>Terbitkan</strong> untuk menampilkan banner. Untuk menghentikan, ubah ke <strong>Draf</strong> atau buang ke tempat sampah. Perubahan tampil di situs dalam beberapa detik.</p>
		<script>
		(() => {
			const input = document.getElementById('melekinfo-banner-src');
			const preview = document.getElementById('melekinfo-banner-preview');
			const show = () => {
				preview.src = input.value;
				preview.style.display = input.value ? 'block' : 'none';
			};
			input.addEventListener('input', show);
			let frame;
			document.getElementById('melekinfo-banner-pick').addEventListener('click', () => {
				frame ??= wp.media({ title: 'Pilih gambar banner', button: { text: 'Pakai gambar ini' }, library: { type: 'image' }, multiple: false });
				frame.off('select').on('select', () => {
					input.value = frame.state().get('selection').first().toJSON().url;
					show();
				});
				frame.open();
			});
		})();
		</script>
		<?php
	}, 'melekinfo_banner', 'normal', 'high');
});

/** Ukuran gambar (lebar, tinggi) dari Media Library atau URL luar; [0, 0] bila tidak terbaca. */
function melekinfo_banner_size(string $src): array {
	$attachment_id = attachment_url_to_postid($src);
	if ($attachment_id && ($img = wp_get_attachment_image_src($attachment_id, 'full'))) {
		return [(int) $img[1], (int) $img[2]];
	}
	$res = wp_safe_remote_get($src, ['timeout' => 8, 'limit_response_size' => 5 * MB_IN_BYTES]);
	if (!is_wp_error($res) && wp_remote_retrieve_response_code($res) === 200) {
		$info = @getimagesizefromstring(wp_remote_retrieve_body($res));
		if ($info) {
			return [(int) $info[0], (int) $info[1]];
		}
	}
	return [0, 0];
}

add_action('save_post_melekinfo_banner', function ($post_id) {
	if (!isset($_POST['melekinfo_banner_nonce']) || !wp_verify_nonce($_POST['melekinfo_banner_nonce'], 'melekinfo_banner')) {
		return;
	}
	if (wp_is_post_autosave($post_id) || !current_user_can('edit_post', $post_id)) {
		return;
	}
	$src = esc_url_raw(trim(wp_unslash($_POST['melekinfo_banner_src'] ?? '')));
	$old_src = (string) get_post_meta($post_id, 'melekinfo_banner_src', true);
	update_post_meta($post_id, 'melekinfo_banner_src', $src);
	update_post_meta($post_id, 'melekinfo_banner_href', esc_url_raw(trim(wp_unslash($_POST['melekinfo_banner_href'] ?? ''))));
	$placements = array_values(array_intersect(array_keys(MELEKINFO_BANNER_PLACEMENTS), (array) ($_POST['melekinfo_banner_placements'] ?? [])));
	update_post_meta($post_id, 'melekinfo_banner_placements', $placements);
	$until = sanitize_text_field(wp_unslash($_POST['melekinfo_banner_until'] ?? ''));
	update_post_meta($post_id, 'melekinfo_banner_until', preg_match('/^\d{4}-\d{2}-\d{2}$/', $until) ? $until : '');
	// Ukuran dipakai frontend untuk atribut width/height (mencegah halaman bergeser saat gambar dimuat).
	if ($src && ($src !== $old_src || !get_post_meta($post_id, 'melekinfo_banner_width', true))) {
		[$w, $h] = melekinfo_banner_size($src);
		update_post_meta($post_id, 'melekinfo_banner_width', $w);
		update_post_meta($post_id, 'melekinfo_banner_height', $h);
	}
});

// Kolom daftar banner: pratinjau, posisi, masa berlaku.
add_filter('manage_melekinfo_banner_posts_columns', fn($cols) => array_slice($cols, 0, 2, true) + [
	'melekinfo_banner_img' => 'Gambar',
	'melekinfo_banner_placements' => 'Posisi',
	'melekinfo_banner_until' => 'Berlaku sampai',
] + array_slice($cols, 2, null, true));
add_action('manage_melekinfo_banner_posts_custom_column', function ($column, $post_id) {
	if ($column === 'melekinfo_banner_img' && ($src = get_post_meta($post_id, 'melekinfo_banner_src', true))) {
		printf('<img src="%s" alt="" style="max-width:160px;max-height:80px;border-radius:4px">', esc_url($src));
	} elseif ($column === 'melekinfo_banner_placements') {
		$labels = array_map(fn($p) => strtok(MELEKINFO_BANNER_PLACEMENTS[$p] ?? $p, ' ('), (array) (get_post_meta($post_id, 'melekinfo_banner_placements', true) ?: []));
		echo esc_html(implode(', ', $labels) ?: '—');
	} elseif ($column === 'melekinfo_banner_until') {
		$until = (string) get_post_meta($post_id, 'melekinfo_banner_until', true);
		if (!$until) {
			echo 'Tanpa batas';
		} elseif ($until < wp_date('Y-m-d')) {
			echo '<span style="color:#b32d2e">Kedaluwarsa (' . esc_html($until) . ')</span>';
		} else {
			echo esc_html($until);
		}
	}
}, 10, 2);

// Banner aktif untuk frontend: terbit, punya gambar + link + posisi, dan belum kedaluwarsa.
add_action('rest_api_init', function () {
	register_rest_route('melekinfo/v1', '/banners', [
		'methods' => 'GET',
		'permission_callback' => '__return_true',
		'callback' => function () {
			$today = wp_date('Y-m-d');
			$out = [];
			foreach (get_posts(['post_type' => 'melekinfo_banner', 'post_status' => 'publish', 'numberposts' => 100, 'orderby' => 'date', 'order' => 'DESC']) as $post) {
				$src = (string) get_post_meta($post->ID, 'melekinfo_banner_src', true);
				$href = (string) get_post_meta($post->ID, 'melekinfo_banner_href', true);
				$placements = (array) (get_post_meta($post->ID, 'melekinfo_banner_placements', true) ?: []);
				$until = (string) get_post_meta($post->ID, 'melekinfo_banner_until', true);
				if (!$src || !$href || !$placements || ($until && $until < $today)) {
					continue;
				}
				$out[] = [
					'campaign' => html_entity_decode(get_the_title($post), ENT_QUOTES),
					'href' => $href,
					'src' => $src,
					'width' => (int) get_post_meta($post->ID, 'melekinfo_banner_width', true),
					'height' => (int) get_post_meta($post->ID, 'melekinfo_banner_height', true),
					'placements' => $placements,
					'until' => $until ?: null,
				];
			}
			return $out;
		},
	]);
});

// ---------------------------------------------------------------------------
// 2h. Media sosial dan saluran "Ikuti kami": dikelola di wp-admin → Media Sosial, tanpa deploy.
//     Frontend membaca /wp-json/melekinfo/v1/social (ikon footer, sameAs Google, tombol Ikuti).
// ---------------------------------------------------------------------------
const MELEKINFO_SOCIAL_FIELDS = [
	'facebook' => ['Facebook', 'https://www.facebook.com/namahalaman'],
	'instagram' => ['Instagram', 'https://www.instagram.com/namaakun/'],
	'tiktok' => ['TikTok', 'https://www.tiktok.com/@namaakun'],
	'x' => ['X (Twitter)', 'https://x.com/namaakun'],
	'youtube' => ['YouTube', 'https://www.youtube.com/@namakanal'],
	'whatsappChannel' => ['WhatsApp Channel', 'https://whatsapp.com/channel/XXXX'],
	'googleNews' => ['Google News', 'https://news.google.com/publications/XXXX'],
];

function melekinfo_social(): array {
	$saved = (array) get_option('melekinfo_social', []);
	$out = [];
	foreach (array_keys(MELEKINFO_SOCIAL_FIELDS) as $key) {
		$out[$key] = (string) ($saved[$key] ?? '');
	}
	return $out;
}

add_action('admin_init', function () {
	register_setting('melekinfo_social', 'melekinfo_social', [
		'type' => 'array',
		'sanitize_callback' => function ($input) {
			$clean = [];
			foreach (array_keys(MELEKINFO_SOCIAL_FIELDS) as $key) {
				$url = esc_url_raw(trim((string) ($input[$key] ?? '')), ['https']);
				$clean[$key] = $url;
			}
			return $clean;
		},
	]);
});
// Editor (bukan hanya admin) boleh mengubah akun sosial.
add_filter('option_page_capability_melekinfo_social', fn() => 'edit_others_posts');

add_action('admin_menu', function () {
	add_menu_page('Media Sosial', 'Media Sosial', 'edit_others_posts', 'melekinfo-social', function () {
		$values = melekinfo_social();
		?>
		<div class="wrap">
			<h1>Media Sosial</h1>
			<p>Akun resmi yang tampil sebagai ikon di footer situs dan dikenali Google sebagai milik MelekInfo. WhatsApp Channel dan Google News tampil sebagai tombol <strong>Ikuti</strong> di akhir artikel. Kolom yang kosong tidak ditampilkan. Perubahan tampil di situs dalam beberapa detik setelah disimpan.</p>
			<form method="post" action="options.php">
				<?php settings_fields('melekinfo_social'); ?>
				<table class="form-table" role="presentation">
					<?php foreach (MELEKINFO_SOCIAL_FIELDS as $key => [$label, $placeholder]) : ?>
						<tr>
							<th scope="row"><label for="melekinfo-social-<?php echo esc_attr($key); ?>"><?php echo esc_html($label); ?></label></th>
							<td><input type="url" class="regular-text" name="melekinfo_social[<?php echo esc_attr($key); ?>]" id="melekinfo-social-<?php echo esc_attr($key); ?>" value="<?php echo esc_attr($values[$key]); ?>" placeholder="<?php echo esc_attr($placeholder); ?>"></td>
						</tr>
					<?php endforeach; ?>
				</table>
				<p class="description">Isi link lengkap halaman profil (diawali https://). Link "bagikan" seperti facebook.com/share/... sebaiknya diganti alamat halaman aslinya.</p>
				<?php submit_button('Simpan'); ?>
			</form>
		</div>
		<?php
	}, 'dashicons-share', 26);
});

add_action('rest_api_init', function () {
	register_rest_route('melekinfo/v1', '/social', [
		'methods' => 'GET',
		'permission_callback' => '__return_true',
		'callback' => fn() => melekinfo_social(),
	]);
});

// ---------------------------------------------------------------------------
// 2i. Pendapatan: ringkasan komisi afiliasi di wp-admin (hanya Administrator).
//     AccessTrade: konversi + komisi (pending/disetujui/ditolak) dan pembayaran, disinkronkan
//     harian lewat API resmi (gurkha.accesstrade.global). API tidak menyediakan jumlah klik.
//     AdSense dan GA4 dilihat lewat Site Kit.
// ---------------------------------------------------------------------------
const MELEKINFO_AT_API = 'https://gurkha.accesstrade.global';

function melekinfo_at_auth(): array {
	return (array) get_option('melekinfo_at_auth', []);
}

function melekinfo_b64url(string $s): string {
	return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
}

/** GET ke API publisher AccessTrade dengan JWT HS256 (sub = userUid, ditandatangani secretKey). */
function melekinfo_at_get(string $path, array $query) {
	$auth = melekinfo_at_auth();
	if (empty($auth['userUid']) || empty($auth['secretKey'])) {
		return new WP_Error('melekinfo_at', 'AccessTrade belum dihubungkan.');
	}
	$jwt = melekinfo_b64url('{"alg":"HS256","typ":"JWT"}') . '.' . melekinfo_b64url(wp_json_encode(['sub' => $auth['userUid'], 'iat' => time()]));
	$jwt .= '.' . melekinfo_b64url(hash_hmac('sha256', $jwt, $auth['secretKey'], true));
	$res = wp_remote_get(MELEKINFO_AT_API . $path . '?' . http_build_query($query), [
		'timeout' => 20,
		'headers' => ['Authorization' => 'Bearer ' . $jwt, 'X-Accesstrade-User-Type' => 'publisher', 'Accept' => 'application/json'],
	]);
	if (is_wp_error($res)) {
		return $res;
	}
	$code = wp_remote_retrieve_response_code($res);
	if ($code === 401 || $code === 403) {
		return new WP_Error('melekinfo_at_auth', 'Kunci AccessTrade ditolak (password AccessTrade diganti?). Hubungkan ulang.');
	}
	if ($code !== 200) {
		return new WP_Error('melekinfo_at', "AccessTrade membalas HTTP $code.");
	}
	return json_decode(wp_remote_retrieve_body($res), true);
}

/**
 * Sinkronisasi: konversi yang dibuat atau berubah status dalam 7 hari terakhir (batas API per
 * permintaan, maks 1 permintaan per 5 menit), lalu pembayaran 6 bulan terakhir. Disimpan per
 * conversionId supaya perubahan pending → disetujui tercatat.
 */
function melekinfo_revenue_sync(): string {
	$tz = wp_timezone();
	$to = new DateTime('now', $tz);
	$from = (clone $to)->modify('-7 days');
	$stored = (array) get_option('melekinfo_at_conversions', []);
	$first = !$stored;
	$report = melekinfo_at_get('/v1/publishers/me/reports/conversion', [
		'fromDate' => $from->format('Y-m-d\TH:i:s'),
		'toDate' => $to->format('Y-m-d\TH:i:s'),
		// Sinkron pertama: konversi baru; berikutnya: yang statusnya berubah (pending → disetujui).
		'periodBase' => $first ? 'CONVERSION_DATE' : 'UPDATED_DATE',
	]);
	if (is_wp_error($report)) {
		update_option('melekinfo_at_sync', ['time' => time(), 'error' => $report->get_error_message()], false);
		return $report->get_error_message();
	}
	foreach ((array) ($report['conversionReportItems'] ?? []) as $item) {
		$stored[(string) $item['conversionId']] = [
			'time' => (string) ($item['conversionTime'] ?? ''),
			'campaign' => (string) ($item['campaignName'] ?? ''),
			'status' => (string) ($item['status'] ?? ''),
			'reward' => (float) ($item['reward'] ?? 0),
			'amount' => (float) ($item['transactionAmount'] ?? 0),
		];
	}
	// Simpan 400 hari terakhir saja.
	$cutoff = (new DateTime('-400 days', $tz))->format('Y-m-d');
	$stored = array_filter($stored, fn($c) => substr($c['time'], 0, 10) >= $cutoff);
	update_option('melekinfo_at_conversions', $stored, false);

	$payments = melekinfo_at_get('/v1/publishers/me/payment', [
		'fromMonth' => (new DateTime('-6 months', $tz))->format('Y-m'),
		'toMonth' => $to->format('Y-m'),
	]);
	if (!is_wp_error($payments)) {
		update_option('melekinfo_at_payments', (array) $payments, false);
	}
	update_option('melekinfo_at_sync', ['time' => time(), 'error' => is_wp_error($payments) ? $payments->get_error_message() : ''], false);
	return '';
}

add_action('melekinfo_revenue_sync', 'melekinfo_revenue_sync');
add_action('init', function () {
	if (!wp_next_scheduled('melekinfo_revenue_sync')) {
		wp_schedule_event(time() + HOUR_IN_SECONDS, 'daily', 'melekinfo_revenue_sync');
	}
});

/** Ringkasan per status untuk rentang tanggal [from, to] (Y-m-d). */
function melekinfo_revenue_totals(string $from, string $to): array {
	$totals = ['APPROVED' => [0, 0.0], 'PENDING' => [0, 0.0], 'REJECTED' => [0, 0.0]];
	foreach ((array) get_option('melekinfo_at_conversions', []) as $c) {
		$day = substr($c['time'], 0, 10);
		if ($day >= $from && $day <= $to && isset($totals[$c['status']])) {
			$totals[$c['status']][0]++;
			$totals[$c['status']][1] += $c['reward'];
		}
	}
	return $totals;
}

function melekinfo_rupiah(float $n): string {
	return 'Rp' . number_format($n, 0, ',', '.');
}

function melekinfo_revenue_summary_html(): string {
	$auth = melekinfo_at_auth();
	if (empty($auth['userUid'])) {
		return '<p>AccessTrade belum dihubungkan. <a href="' . esc_url(admin_url('admin.php?page=melekinfo-revenue')) . '">Hubungkan sekarang</a>.</p>';
	}
	$today = wp_date('Y-m-d');
	$ranges = [
		'Bulan ini' => [wp_date('Y-m-01'), $today],
		'30 hari terakhir' => [wp_date('Y-m-d', strtotime('-29 days')), $today],
	];
	$labels = ['APPROVED' => 'Disetujui', 'PENDING' => 'Pending', 'REJECTED' => 'Ditolak'];
	$html = '<table class="widefat striped" style="margin-bottom:12px"><thead><tr><th>AccessTrade</th>';
	foreach ($labels as $label) {
		$html .= '<th>' . esc_html($label) . '</th>';
	}
	$html .= '</tr></thead><tbody>';
	foreach ($ranges as $name => [$from, $to]) {
		$t = melekinfo_revenue_totals($from, $to);
		$html .= '<tr><td>' . esc_html($name) . '</td>';
		foreach (array_keys($labels) as $s) {
			$html .= '<td><strong>' . esc_html(melekinfo_rupiah($t[$s][1])) . '</strong><br><span class="description">' . (int) $t[$s][0] . ' konversi</span></td>';
		}
		$html .= '</tr>';
	}
	$html .= '</tbody></table>';
	$sync = (array) get_option('melekinfo_at_sync', []);
	$html .= '<p class="description">Komisi <strong>pending</strong> belum pasti cair: menunggu persetujuan pengiklan (biasanya 30–60 hari). ';
	$html .= !empty($sync['time']) ? 'Sinkron terakhir: ' . esc_html(wp_date('j M Y H:i', $sync['time'])) . '.' : 'Belum pernah disinkronkan.';
	$html .= '</p>';
	if (!empty($sync['error'])) {
		$html .= '<p style="color:#b32d2e">' . esc_html($sync['error']) . '</p>';
	}
	return $html;
}

// Widget dashboard, hanya untuk Administrator.
add_action('wp_dashboard_setup', function () {
	if (current_user_can('manage_options')) {
		wp_add_dashboard_widget('melekinfo_revenue', 'Pendapatan', function () {
			echo melekinfo_revenue_summary_html();
			printf('<p><a href="%s">Lihat detail →</a> · AdSense dan traffic: menu <strong>Site Kit</strong>.</p>', esc_url(admin_url('admin.php?page=melekinfo-revenue')));
		});
	}
});

// Hubungkan akun: email + password AccessTrade ditukar dengan userUid + secretKey (User
// Provisioning API). Password hanya dipakai untuk permintaan ini dan tidak disimpan.
add_action('admin_post_melekinfo_at_connect', function () {
	if (!current_user_can('manage_options') || !check_admin_referer('melekinfo_at_connect')) {
		wp_die('Tidak diizinkan.');
	}
	$email = sanitize_email(wp_unslash($_POST['email'] ?? ''));
	$password = (string) wp_unslash($_POST['password'] ?? '');
	$msg = 'Email dan password wajib diisi.';
	if ($email && $password !== '') {
		// countryCode wajib (tidak disebut di dokumentasi; tanpa ini API membalas 400).
		$res = wp_remote_get(MELEKINFO_AT_API . '/publishers/auth/' . rawurlencode($email) . '?countryCode=ID', [
			'timeout' => 20,
			'headers' => ['Authorization' => hash('sha256', $email . ':' . md5($password)), 'Accept' => 'application/json'],
		]);
		$body = is_wp_error($res) ? null : json_decode(wp_remote_retrieve_body($res), true);
		if (!empty($body['userUid']) && !empty($body['secretKey'])) {
			update_option('melekinfo_at_auth', ['userUid' => $body['userUid'], 'secretKey' => $body['secretKey'], 'email' => $email], false);
			$sync_error = melekinfo_revenue_sync();
			$msg = $sync_error ? "Terhubung, tapi sinkron pertama gagal: $sync_error" : 'AccessTrade terhubung dan data sudah disinkronkan.';
		} else {
			$msg = is_wp_error($res) ? 'Tidak bisa menghubungi AccessTrade: ' . $res->get_error_message() : 'Login AccessTrade gagal (HTTP ' . wp_remote_retrieve_response_code($res) . (!empty($body['errorMessage']) ? ': ' . $body['errorMessage'] : '') . '). Periksa email dan password.';
		}
	}
	unset($password);
	set_transient('melekinfo_revenue_notice', $msg, 60);
	wp_safe_redirect(admin_url('admin.php?page=melekinfo-revenue'));
	exit;
});

add_action('admin_post_melekinfo_at_sync', function () {
	if (!current_user_can('manage_options') || !check_admin_referer('melekinfo_at_sync')) {
		wp_die('Tidak diizinkan.');
	}
	$last = (int) (((array) get_option('melekinfo_at_sync', []))['time'] ?? 0);
	// API AccessTrade membatasi 1 permintaan laporan per 5 menit.
	$msg = time() - $last < 5 * MINUTE_IN_SECONDS ? 'Tunggu 5 menit sejak sinkron terakhir (batas API AccessTrade).' : (melekinfo_revenue_sync() ?: 'Data diperbarui.');
	set_transient('melekinfo_revenue_notice', $msg, 60);
	wp_safe_redirect(admin_url('admin.php?page=melekinfo-revenue'));
	exit;
});

add_action('admin_post_melekinfo_at_disconnect', function () {
	if (!current_user_can('manage_options') || !check_admin_referer('melekinfo_at_disconnect')) {
		wp_die('Tidak diizinkan.');
	}
	delete_option('melekinfo_at_auth');
	set_transient('melekinfo_revenue_notice', 'AccessTrade diputus. Data yang sudah tersimpan tetap ada.', 60);
	wp_safe_redirect(admin_url('admin.php?page=melekinfo-revenue'));
	exit;
});

add_action('admin_menu', function () {
	add_menu_page('Pendapatan', 'Pendapatan', 'manage_options', 'melekinfo-revenue', function () {
		$auth = melekinfo_at_auth();
		$notice = get_transient('melekinfo_revenue_notice');
		delete_transient('melekinfo_revenue_notice');
		?>
		<div class="wrap">
			<h1>Pendapatan</h1>
			<?php if ($notice) : ?><div class="notice notice-info"><p><?php echo esc_html($notice); ?></p></div><?php endif; ?>
			<p>Ringkasan komisi afiliasi. <strong>AdSense</strong> dan traffic dilihat di menu <strong>Site Kit</strong> setelah AdSense disetujui dan dihubungkan.</p>

			<h2>AccessTrade</h2>
			<?php if (empty($auth['userUid'])) : ?>
				<p>Masukkan email dan password akun AccessTrade <strong>sekali</strong>. Password hanya dipakai untuk meminta kunci API dan <strong>tidak disimpan</strong>. Bila password AccessTrade diganti, hubungkan ulang.</p>
				<form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
					<input type="hidden" name="action" value="melekinfo_at_connect">
					<?php wp_nonce_field('melekinfo_at_connect'); ?>
					<table class="form-table" role="presentation">
						<tr><th scope="row"><label for="at-email">Email AccessTrade</label></th><td><input type="email" class="regular-text" name="email" id="at-email" required autocomplete="off"></td></tr>
						<tr><th scope="row"><label for="at-password">Password AccessTrade</label></th><td><input type="password" class="regular-text" name="password" id="at-password" required autocomplete="off"></td></tr>
					</table>
					<?php submit_button('Hubungkan AccessTrade'); ?>
				</form>
			<?php else : ?>
				<?php echo melekinfo_revenue_summary_html(); ?>
				<p>Terhubung sebagai <strong><?php echo esc_html($auth['email'] ?? ''); ?></strong>. Data diperbarui otomatis sekali sehari.</p>
				<form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>" style="display:inline">
					<input type="hidden" name="action" value="melekinfo_at_sync"><?php wp_nonce_field('melekinfo_at_sync'); ?>
					<?php submit_button('Sinkronkan sekarang', 'secondary', 'submit', false); ?>
				</form>
				<form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>" style="display:inline;margin-left:8px">
					<input type="hidden" name="action" value="melekinfo_at_disconnect"><?php wp_nonce_field('melekinfo_at_disconnect'); ?>
					<?php submit_button('Putuskan', 'link-delete', 'submit', false); ?>
				</form>

				<h3>Konversi terbaru</h3>
				<?php
				$items = (array) get_option('melekinfo_at_conversions', []);
				uasort($items, fn($a, $b) => strcmp($b['time'], $a['time']));
				$items = array_slice($items, 0, 20, true);
				?>
				<?php if (!$items) : ?>
					<p class="description">Belum ada konversi.</p>
				<?php else : ?>
					<table class="widefat striped"><thead><tr><th>Waktu</th><th>Campaign</th><th>Status</th><th>Nilai transaksi</th><th>Komisi</th></tr></thead><tbody>
					<?php foreach ($items as $c) : ?>
						<tr><td><?php echo esc_html($c['time']); ?></td><td><?php echo esc_html($c['campaign']); ?></td><td><?php echo esc_html(['APPROVED' => 'Disetujui', 'PENDING' => 'Pending', 'REJECTED' => 'Ditolak'][$c['status']] ?? $c['status']); ?></td><td><?php echo esc_html(melekinfo_rupiah($c['amount'])); ?></td><td><?php echo esc_html(melekinfo_rupiah($c['reward'])); ?></td></tr>
					<?php endforeach; ?>
					</tbody></table>
				<?php endif; ?>

				<h3>Pembayaran</h3>
				<?php $payments = (array) get_option('melekinfo_at_payments', []); ?>
				<?php if (!$payments) : ?>
					<p class="description">Belum ada data pembayaran.</p>
				<?php else : ?>
					<table class="widefat striped"><thead><tr><th>Komisi bulan</th><th>Status</th><th>Jumlah</th><th>Sudah dibayar</th><th>Belum dibayar</th><th>Tanggal bayar</th></tr></thead><tbody>
					<?php foreach ($payments as $p) : ?>
						<tr><td><?php echo esc_html($p['rewardApprovedMonth'] ?? ''); ?></td><td><?php echo esc_html($p['status'] ?? ''); ?></td><td><?php echo esc_html(melekinfo_rupiah((float) ($p['totalAmount'] ?? 0))); ?></td><td><?php echo esc_html(melekinfo_rupiah((float) ($p['paidAmount'] ?? 0))); ?></td><td><?php echo esc_html(melekinfo_rupiah((float) ($p['unpaidAmount'] ?? 0))); ?></td><td><?php echo esc_html($p['paymentDate'] ?? '—'); ?></td></tr>
					<?php endforeach; ?>
					</tbody></table>
				<?php endif; ?>
			<?php endif; ?>
		</div>
		<?php
	}, 'dashicons-chart-line', 3);
});

// ---------------------------------------------------------------------------
// 3. Pratinjau draf di frontend (link bertanda tangan HMAC, berlaku 1 jam)
// ---------------------------------------------------------------------------
function melekinfo_preview_sig(int $id, int $exp): string {
	return hash_hmac('sha256', "{$id}.{$exp}", defined('MELEKINFO_PREVIEW_SECRET') ? MELEKINFO_PREVIEW_SECRET : '');
}

add_filter('preview_post_link', function ($link, $post) {
	if ($post->post_type !== 'post') {
		return $link;
	}
	$exp = time() + HOUR_IN_SECONDS;
	return add_query_arg(
		['id' => $post->ID, 'exp' => $exp, 'sig' => melekinfo_preview_sig($post->ID, $exp)],
		melekinfo_frontend_url('/preview')
	);
}, 20, 2);

// ---------------------------------------------------------------------------
// 4. Refresh cache frontend setiap kali konten berubah
// ---------------------------------------------------------------------------
$GLOBALS['melekinfo_revalidate'] = false;
$melekinfo_flag = function () {
	$GLOBALS['melekinfo_revalidate'] = true;
};

foreach (['save_post_post', 'save_post_melekinfo_banner'] as $hook) {
	add_action($hook, function ($post_id) use ($melekinfo_flag) {
		if (!wp_is_post_revision($post_id) && !wp_is_post_autosave($post_id)) {
			$melekinfo_flag();
		}
	});
}
foreach (['deleted_post', 'trashed_post', 'untrashed_post', 'created_term', 'edited_term', 'delete_term', 'profile_update', 'attachment_updated', 'add_option_melekinfo_social', 'update_option_melekinfo_social'] as $hook) {
	add_action($hook, $melekinfo_flag);
}
// Artikel terjadwal yang baru terbit otomatis.
add_action('transition_post_status', function ($new, $old) use ($melekinfo_flag) {
	if ($new !== $old && ($new === 'publish' || $old === 'publish')) {
		$melekinfo_flag();
	}
}, 10, 2);

// Satu panggilan per request, walau banyak hook terpicu.
add_action('shutdown', function () {
	if (!$GLOBALS['melekinfo_revalidate'] || !defined('MELEKINFO_REVALIDATE_URL')) {
		return;
	}
	// Blocking dengan timeout pendek: request non-blocking PHP bisa terputus sebelum terkirim.
	// Di jaringan internal Docker panggilan ini hanya butuh beberapa milidetik.
	$res = wp_remote_post(MELEKINFO_REVALIDATE_URL, [
		'timeout' => 2,
		'headers' => [
			'Content-Type' => 'application/json',
			'X-Revalidate-Secret' => defined('MELEKINFO_REVALIDATE_SECRET') ? MELEKINFO_REVALIDATE_SECRET : '',
		],
		'body' => '{}',
	]);
	if (is_wp_error($res) || wp_remote_retrieve_response_code($res) !== 200) {
		error_log('[melekinfo] Gagal refresh cache frontend: ' . (is_wp_error($res) ? $res->get_error_message() : wp_remote_retrieve_response_code($res)));
	}
});

// ---------------------------------------------------------------------------
// 5. CMS bukan situs publik
// ---------------------------------------------------------------------------
// Pengunjung yang membuka halaman depan WordPress diarahkan ke frontend dengan path yang sama.
add_action('template_redirect', function () {
	if (is_admin() || wp_doing_ajax() || wp_doing_cron() || is_preview()) {
		return;
	}
	wp_redirect(melekinfo_frontend_url(wp_parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/'), 301);
	exit;
});

add_action('send_headers', fn() => header('X-Robots-Tag: noindex, nofollow'));
add_filter('wp_sitemaps_enabled', '__return_false');
add_filter('xmlrpc_enabled', '__return_false');
add_filter('xmlrpc_methods', fn() => []);
remove_action('wp_head', 'rsd_link');
remove_action('wp_head', 'wp_generator');

// Komentar tidak ditampilkan di frontend; matikan supaya tidak jadi sarang spam.
add_filter('comments_open', '__return_false', 20);
add_filter('pings_open', '__return_false', 20);
add_action('admin_menu', fn() => remove_menu_page('edit-comments.php'));
add_action('init', function () {
	remove_post_type_support('post', 'comments');
	remove_post_type_support('post', 'trackbacks');
});

// Petunjuk singkat untuk penulis di dashboard.
add_action('wp_dashboard_setup', function () {
	wp_add_dashboard_widget('melekinfo_tips', 'Panduan menulis MelekInfo', function () {
		echo '<ul style="list-style:disc;padding-left:1.2em">';
		echo '<li>Isi <strong>Ringkasan</strong> (excerpt) 120–160 karakter: dipakai sebagai meta description Google.</li>';
		echo '<li>Pasang <strong>Gambar unggulan</strong> minimal 1200px, rasio 16:9.</li>';
		echo '<li>Pilih satu <strong>Kategori</strong> utama; URL artikel memakai kategori pertama.</li>';
		echo '<li><strong>Sematkan</strong> artikel (Sticky) untuk menjadikannya headline beranda.</li>';
		echo '<li>Iklan disisipkan otomatis di antara paragraf, tidak perlu ditambahkan manual.</li>';
		echo '</ul>';
		printf('<p><a href="%s" target="_blank">Buka situs MelekInfo ↗</a></p>', esc_url(melekinfo_frontend_url()));
	});
});
