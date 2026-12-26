<?php
/**
 * Plugin Name: Khel खोज Experiences
 * Description: Full-screen Write, Draw and Ball n Wall interaction spaces for Khel खोज.
 * Version: 0.9.0
 * Author: Khel खोज
 * License: GPL-2.0-or-later
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/**
 * Shortcode: [khel_khoj_experiences mode="play"]
 * Modes: play, write, draw.
 */
function khel_khoj_experiences_shortcode( $atts = array() ) {
    $atts = shortcode_atts(
        array(
            'mode'   => 'play',
            'height' => '780',
            'title'  => 'Khel खोज interactive workspace',
        ),
        $atts,
        'khel_khoj_experiences'
    );

    $mode = sanitize_key( $atts['mode'] );
    if ( ! in_array( $mode, array( 'play', 'write', 'draw' ), true ) ) {
        $mode = 'play';
    }

    $height = absint( $atts['height'] );
    $height = min( 1600, max( 420, $height ) );
    $src    = plugin_dir_url( __FILE__ ) . 'index.html?mode=' . rawurlencode( $mode ) . '&v=19';

    return sprintf(
        '<style>.khel-khoj-experiences-embed{width:100%%;max-width:100%%;overflow:hidden}.khel-khoj-experiences-embed iframe{display:block;width:100%%;height:min(%3$dpx,100dvh);border:0;border-radius:8px}@media(max-width:760px){.khel-khoj-experiences-embed{width:100vw!important;max-width:100vw!important;margin-left:calc(50%% - 50vw)}.khel-khoj-experiences-embed iframe{height:100vh!important;height:100dvh!important;border-radius:0!important}body.admin-bar .khel-khoj-experiences-embed iframe{height:calc(100vh - 46px)!important;height:calc(100dvh - 46px)!important}}</style><div class="khel-khoj-experiences-embed"><iframe src="%1$s" title="%2$s" loading="eager" allow="fullscreen; clipboard-write; web-share" allowfullscreen></iframe></div>',
        esc_url( $src ),
        esc_attr( $atts['title'] ),
        $height
    );
}
add_shortcode( 'khel_khoj_experiences', 'khel_khoj_experiences_shortcode' );

/**
 * Let the Make page launch Play in a fullscreen iframe from the Play choice.
 */
function khel_khoj_experiences_enqueue_make_launcher() {
    if ( is_page( 'make' ) ) {
        wp_enqueue_script(
            'khel-khoj-make-play-launcher',
            plugin_dir_url( __FILE__ ) . 'core/launch-play.js?v=19',
            array(),
            '0.9.0',
            true
        );
    }
}
add_action( 'wp_enqueue_scripts', 'khel_khoj_experiences_enqueue_make_launcher' );
