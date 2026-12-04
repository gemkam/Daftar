/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Public showcase page for clients (public/showcase.html) at /showcase
  async rewrites() { return [{ source: '/showcase', destination: '/showcase.html' }]; },
};
module.exports = nextConfig;
