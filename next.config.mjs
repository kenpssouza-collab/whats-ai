/** @type {import('next').NextConfig} */

// Pacotes que precisam rodar como módulos Node nativos (CJS require) e
// NÃO podem ser bundlados pelo webpack — caso contrário webpack tenta
// resolver coisas como `child_process`, `stream`, ou quebra bindings
// nativos como `bufferutil`.
const NODE_EXTERNALS = [
  "@whiskeysockets/baileys",
  "@anthropic-ai/bedrock-sdk",
  "@anthropic-ai/sdk",
  "@aws-sdk/client-bedrock-runtime",
  "@aws-sdk/credential-providers",
  "@smithy/eventstream-serde-node",
  "@smithy/protocol-http",
  "@smithy/util-base64",
  "better-sqlite3",
  "pino",
  "pino-pretty",
  "ws",
  "sharp",
  "bufferutil",
  "utf-8-validate",
];

const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverComponentsExternalPackages: NODE_EXTERNALS,
  },
  webpack: (config, { isServer }) => {
    if (!isServer) return config;
    const externals = Array.isArray(config.externals) ? config.externals : [];
    externals.push(({ request }, callback) => {
      if (typeof request === "string") {
        const match = NODE_EXTERNALS.some(
          (pkg) => request === pkg || request.startsWith(`${pkg}/`),
        );
        if (match) return callback(null, `commonjs ${request}`);
      }
      callback();
    });
    config.externals = externals;
    return config;
  },
};

export default nextConfig;
