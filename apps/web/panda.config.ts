import { defineConfig } from '@pandacss/dev';
import { createPreset } from '@park-ui/panda-preset';
import jade from '@park-ui/panda-preset/colors/jade';
import sand from '@park-ui/panda-preset/colors/sand';

const parkPreset = createPreset({
  accentColor: jade,
  grayColor: sand,
  radius: 'md',
});

// Patch two Panda v2 deprecations/bugs in @park-ui/panda-preset@0.43.1:
// 1. Array conditions are deprecated in Panda v2 -> convert `hover` to `@slot` block form.
if (parkPreset.conditions?.extend?.hover) {
  parkPreset.conditions.extend.hover = {
    '@media (hover: hover) and (pointer: fine)': { '&:is(:hover, [data-hover])': '@slot' },
  };
}
// 2. `fieldset.base.legend` uses `+ *` instead of `& + *` (would emit invalid CSS property).
const fieldsetLegend = parkPreset.theme?.extend?.slotRecipes?.fieldset?.base?.legend as
  | Record<string, unknown>
  | undefined;
if (fieldsetLegend && '+ *' in fieldsetLegend) {
  fieldsetLegend['& + *'] = fieldsetLegend['+ *'];
  delete fieldsetLegend['+ *'];
}

// Readiness rule (§3 #2): do NOT set `jsxFramework: 'solid'` (emits Solid 1 code).
// Use framework-agnostic `css()`, `cva`, `sva`, recipes, and tokens only.
export default defineConfig({
  preflight: true,
  presets: [parkPreset],
  include: ['./src/**/*.{ts,tsx}'],
  exclude: [],
  outdir: 'styled-system',
});
