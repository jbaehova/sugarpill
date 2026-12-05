#!/usr/bin/env node
// Empties dist/ before a build, so files from earlier builds (old CLI chunks) never ship.
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

rmSync(fileURLToPath(new URL('../dist', import.meta.url)), { recursive: true, force: true });
