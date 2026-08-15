import { fixViteContentScript } from './fixViteContentScript.js';

console.log('\n################### post build ###################\n');

fixViteContentScript();

console.log(
  `Fixed content script for Vite build.\nVersion: ${process.env.npm_package_version}\nOutput = HellaFast.zip\n`,
);
