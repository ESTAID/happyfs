import vitals from 'eslint-config-next/core-web-vitals';
import ts from 'eslint-config-next/typescript';

const config = [...vitals, ...ts, { ignores: ['.next/**', '.superpowers/**', 'next-env.d.ts'] }];
export default config;
