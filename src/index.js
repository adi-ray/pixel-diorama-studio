// pixel-diorama: sprite-stacked pixel-art dioramas and 30-second vertical Shorts, all in the browser. No server, no AI.
export { Voxels, COLORS } from './voxels.js';
export { RECIPES, buildRecipe, recipeLabel, readSettings } from './recipes.js';
export { ready, registerVoxels, recipeProp, addCustomDef as registerStrip, listProps, listGrounds, TIMES } from './library.js';
export { createDiorama } from './engine.js';
export { describeScene, autoPlace } from './describe.js';
export { PLACES, PRESETS, rollIdea, presetState } from './content.js';
export { carveFourViews } from './carve.js';
export { mountStudio, loadFonts } from './studio.js';
export { defineElements } from './element.js';
import { defineElements } from './element.js';

defineElements();
