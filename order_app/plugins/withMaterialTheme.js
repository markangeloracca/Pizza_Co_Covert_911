/**
 * Android: make the hosting activity's theme a Material one.
 *
 * The identity capture SDK renders its sheet with Material components and
 * requires `AppTheme` to descend from a material theme. Expo's own Android
 * plugin sets the parent to `Theme.AppCompat.DayNight.NoActionBar`, so we
 * swap it for the material theme of the same shape.
 *
 * `Theme.MaterialComponents.DayNight.NoActionBar` is itself a child of that
 * AppCompat theme, so this is a superset: every attribute the app already
 * relied on is still defined, and the existing `<item>` overrides are carried
 * across untouched. Edge-to-edge is applied at runtime on this SDK, not
 * through the theme, so it is unaffected.
 *
 * This runs after Expo's default Android plugins, which is what lets it have
 * the last word on the parent.
 */

const { withAndroidStyles } = require('@expo/config-plugins');

const APP_THEME = 'AppTheme';
const MATERIAL_PARENT = 'Theme.MaterialComponents.DayNight.NoActionBar';

module.exports = function withMaterialTheme(config) {
  return withAndroidStyles(config, (cfg) => {
    const styles = cfg.modResults.resources.style ?? [];
    const appTheme = styles.find((style) => style.$?.name === APP_THEME);
    if (appTheme) appTheme.$.parent = MATERIAL_PARENT;
    return cfg;
  });
};
