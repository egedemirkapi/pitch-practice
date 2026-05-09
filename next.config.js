/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.supabase.co',
      },
    ],
  },
  // Let Node.js handle these packages at runtime instead of bundling them
  serverExternalPackages: ['pdf-parse'],
  // Empty turbopack config to silence the warning
  turbopack: {},
  // Webpack config (fallback when using --webpack flag)
  webpack: (config) => {
    config.resolve.alias.canvas = false;
    config.resolve.alias.encoding = false;
    return config;
  },
}

export default nextConfig
