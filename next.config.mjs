import { existsSync, readdirSync } from 'node:fs';

const isProd = process.env.NODE_ENV === 'production';

const extraApiOrigins = [
  process.env.NEXT_PUBLIC_GOROBO_API_URL,
  process.env.NEXT_PUBLIC_API_BASE_URL,
]
  .map((val) => {
    try {
      return val ? new URL(val).origin : ""
    } catch {
      return ""
    }
  })
  .filter((origin) => /^https?:\/\//i.test(origin))
  .join(" ");

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? '' : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https://*.supabase.co https://lh3.googleusercontent.com https://robu-prod-media.s3.ap-south-1.amazonaws.com https://api.dicebear.com https://images.unsplash.com https://tile.openstreetmap.org https://*.tile.openstreetmap.org",
  `connect-src 'self' http://127.0.0.1:8732/compile https://go-robo.vercel.app https://gorobo.vercel.app https://gorobo-admin.vercel.app https://gorobo.in https://*.supabase.co wss://*.supabase.co https://accounts.google.com https://oauth2.googleapis.com https://www.googleapis.com${
    extraApiOrigins ? ` ${extraApiOrigins}` : ''
  }${
    isProd ? '' : ' http://localhost:3000 http://localhost:3001 http://127.0.0.1:3000 http://127.0.0.1:3001 ws://localhost:*'
  }`,
  "frame-src 'self' https://accounts.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com",
  "frame-ancestors 'none'",
  ...(isProd ? ["upgrade-insecure-requests"] : []),
].join('; ');

// Real 3D models of products. A product without one shows its photo. See docs/product-models.md.
const productModels = existsSync('public/models/products')
  ? readdirSync('public/models/products').filter((file) => file.endsWith('.glb'))
  : [];

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(process.env.STATIC_EXPORT === 'true' ? { output: 'export' } : {}),
  productionBrowserSourceMaps: false,
  env: {
    // Placeholder footage shows on Vercel previews and in development, never on the live shop.
    SHOW_PLACEHOLDER_MEDIA: process.env.VERCEL_ENV === 'preview' || !isProd ? '1' : '',
    PRODUCT_MODELS: productModels.join(','),
  },
  images: {
    unoptimized: true,
  },
  compress: true,
  poweredByHeader: false,
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  transpilePackages: ['@amazecontinuityprojects/amazeui', 'react-native-web'],
  webpack: (config, { isServer }) => {
    config.resolve = config.resolve || {};
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      'react-native$': 'react-native-web',
    };
    if (!isServer) {
      config.resolve.fallback = {
        ...(config.resolve.fallback || {}),
        fs: false,
        path: false,
        child_process: false,
        net: false,
        tls: false,
      };
    }
    return config;
  },
  turbopack: {
    resolveAlias: {
      'react-native': 'react-native-web',
    },
  },
  async headers() {
    return [
      {
        source: '/uno-worker.js',
        headers: [
          { key: 'Content-Security-Policy', value: "default-src 'none'; script-src blob: 'wasm-unsafe-eval'; connect-src https://registry.npmjs.org" },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
        ],
      },
      {
        source: '/:path((?!uno-worker\\.js$).*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: cspDirectives,
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(self), geolocation=(self)',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
