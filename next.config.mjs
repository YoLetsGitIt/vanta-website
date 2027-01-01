/** @type {import('next').NextConfig} */
const nextConfig = {
	output: 'export',
	// The footer's © year (components/CopyrightYear.js): the same in the built page and the browser.
	env: {
		NEXT_PUBLIC_BUILD_YEAR: String(new Date().getFullYear()),
	},
	images: {
		unoptimized: true,
	},
};

export default nextConfig;
