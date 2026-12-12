/**
 * Android: одинаковые пропорции с iPhone.
 *
 * Макеты рассчитаны на ширину ~400 pt (iPhone 15–17). Многие Android-телефоны (особенно с увеличенным
 * «Размером экрана» в настройках) имеют всего 340–380 dp по ширине — поэтому кнопки, шрифты и карточки
 * выглядят «огромными». Плагин подменяет плотность экрана для приложения так, чтобы ширина была
 * не меньше DESIGN_WIDTH_DP: всё уменьшается пропорционально, как на iPhone. Планшеты и широкие
 * экраны не трогаем.
 */
const { withMainActivity, withMainApplication } = require('expo/config-plugins');

const DESIGN_WIDTH_DP = 400;
const MARK = 'kirpichiDesignContext';

const helper = `
/** Сжимает плотность экрана, чтобы ширина приложения была не меньше ${DESIGN_WIDTH_DP} dp (как у iPhone). */
internal fun ${MARK}(base: android.content.Context): android.content.Context {
  val res = base.resources
  val metrics = res.displayMetrics
  val shortSidePx = minOf(metrics.widthPixels, metrics.heightPixels)
  if (shortSidePx <= 0 || metrics.density <= 0f) return base
  if (shortSidePx / metrics.density >= ${DESIGN_WIDTH_DP}f) return base
  val config = android.content.res.Configuration(res.configuration)
  config.densityDpi = shortSidePx * 160 / ${DESIGN_WIDTH_DP}
  return base.createConfigurationContext(config)
}
`;

function addAttach(src, className) {
  if (src.includes(`${MARK}(`)) return src;
  const override = `
  override fun attachBaseContext(base: android.content.Context) {
    super.attachBaseContext(${MARK}(base))
  }
`;
  const re = new RegExp(`(class ${className}\\s*:[^{]*\\{)`);
  if (!re.test(src)) throw new Error(`with-android-design-width: не найден класс ${className}`);
  return src.replace(re, `$1${override}`);
}

module.exports = (config) => {
  config = withMainActivity(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (!src.includes(`fun ${MARK}(`)) src = `${src.trimEnd()}\n${helper}`;
    cfg.modResults.contents = addAttach(src, 'MainActivity');
    return cfg;
  });
  config = withMainApplication(config, (cfg) => {
    cfg.modResults.contents = addAttach(cfg.modResults.contents, 'MainApplication');
    return cfg;
  });
  return config;
};
