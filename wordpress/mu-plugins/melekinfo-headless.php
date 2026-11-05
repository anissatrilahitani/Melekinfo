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
	get_term_meta($term->term_id, 'melekinfo_in_menu', true) !== '0',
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
	$in_menu = get_term_meta($term_id, 'melekinfo_in_menu', true) !== '0';
	return $in_menu ? '#' . (int) get_term_meta($term_id, 'melekinfo_order', true) : '<span style="color:#999">Disembunyikan</span>';
}, 10, 3);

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

add_action('save_post_post', function ($post_id) use ($melekinfo_flag) {
	if (!wp_is_post_revision($post_id) && !wp_is_post_autosave($post_id)) {
		$melekinfo_flag();
	}
});
foreach (['deleted_post', 'trashed_post', 'untrashed_post', 'created_term', 'edited_term', 'delete_term', 'profile_update', 'attachment_updated'] as $hook) {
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
