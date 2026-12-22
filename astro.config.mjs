// @ts-check
import aws from 'astro-sst';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import { fileURLToPath } from 'node:url';
import { defineConfig, fontProviders } from 'astro/config';

// https://astro.build/config
export default defineConfig({
	site: 'https://piano.bobbyyeung.com',
	output: 'server',
	adapter: aws(),
	integrations: [react(), mdx()],
	vite: {
		resolve: {
			alias: {
				'@': fileURLToPath(new URL('./src', import.meta.url)),
			},
		},
	},
	fonts: [
		{
			provider: fontProviders.local(),
			name: 'Inter',
			cssVariable: '--font-inter',
			display: 'swap',
			fallbacks: [],
			optimizedFallbacks: false,
			options: {
				variants: [
					{
						weight: 400,
						style: 'normal',
						src: ['./src/assets/fonts/inter-latin-400-normal.woff2'],
					},
					{
						weight: 500,
						style: 'normal',
						src: ['./src/assets/fonts/inter-latin-500-normal.woff2'],
					},
				],
			},
		},
		{
			provider: fontProviders.local(),
			name: 'IBM Plex Mono',
			cssVariable: '--font-ibm-plex-mono',
			display: 'swap',
			fallbacks: [],
			optimizedFallbacks: false,
			options: {
				variants: [
					{
						weight: 400,
						style: 'normal',
						src: ['./src/assets/fonts/ibm-plex-mono-latin-400-normal.woff2'],
					},
					{
						weight: 500,
						style: 'normal',
						src: ['./src/assets/fonts/ibm-plex-mono-latin-500-normal.woff2'],
					},
				],
			},
		},
		{
			provider: fontProviders.local(),
			name: 'Noto Sans TC',
			cssVariable: '--font-noto-sans-tc',
			display: 'swap',
			fallbacks: ['PingFang TC', 'Microsoft JhengHei', 'sans-serif'],
			options: {
				variants: [
					{
						weight: '100 900',
						style: 'normal',
						src: ['./src/assets/fonts/noto-sans-tc-variable.woff2'],
					},
				],
			},
		},
	],
});
