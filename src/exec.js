import { execFile } from 'node:child_process';

// util.promisify(execFile) depends on execFile's promisify.custom hook. Some hosts
// (Hostinger's LiteSpeed lsnode) wrap child_process and lose it, so the promise
// resolves with a bare string and `{ stdout }` becomes undefined. Build the promise here.
export function runFile(file, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { maxBuffer: 16 * 1024 * 1024, ...options }, (err, stdout, stderr) => {
      if (err) reject(Object.assign(err, { stdout, stderr }));
      else resolve({ stdout, stderr });
    });
  });
}
