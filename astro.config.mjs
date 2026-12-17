// @ts-check
import { defineConfig } from 'astro/config';

// Static site ready for later S3 + CloudFront (e.g. via SST).
// https://astro.build/config
export default defineConfig({
	site: 'https://piano.bobbyyeung.com',
	output: 'static',
});
