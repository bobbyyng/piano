// @ts-check
import aws from 'astro-sst';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import { defineConfig, fontProviders } from 'astro/config';

// https://astro.build/config
export default defineConfig({
	site: 'https://piano.bobbyyeung.com',
	output: 'server',
	adapter: aws(),
	integrations: [react(), mdx()],
	fonts: [
		{
			provider: fontProviders.google(),
			name: 'Inter',
			cssVariable: '--font-inter',
			weights: [400, 500],
			styles: ['normal'],
			subsets: ['latin'],
			display: 'optional',
			fallbacks: [],
			optimizedFallbacks: false,
		},
		{
			provider: fontProviders.google(),
			name: 'IBM Plex Mono',
			cssVariable: '--font-ibm-plex-mono',
			weights: [400, 500],
			styles: ['normal'],
			subsets: ['latin'],
			display: 'optional',
			fallbacks: [],
			optimizedFallbacks: false,
		},
		{
			provider: fontProviders.google(),
			name: 'Noto Sans TC',
			cssVariable: '--font-noto-sans-tc',
			weights: [400, 500],
			styles: ['normal'],
			subsets: ['chinese-traditional'],
			display: 'optional',
			fallbacks: ['PingFang TC', 'Microsoft JhengHei', 'sans-serif'],
		},
	],
});
