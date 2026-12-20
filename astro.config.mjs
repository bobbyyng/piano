// @ts-check
import aws from 'astro-sst';
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
	site: 'https://piano.bobbyyeung.com',
	output: 'server',
	adapter: aws(),
});
