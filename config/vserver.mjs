// Vite config for bin/vserver: a plain static folder, behaving like bserver.
// No 'vite' import, since vite is installed globally.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { SSL_KEY_PATH, SSL_CRT_PATH } = process.env;

// Vite serves dotfiles, which --public would hand to anyone
function hideDotfiles() {
	return {
		name: 'vserver-hide-dotfiles',
		configureServer(server) {
			const root = server.config.root;
			server.middlewares.use((req, res, next) => {
				let url = decodeURIComponent(req.url.split('?')[0]);
				if (url.startsWith('/@fs/')) {
					const file = url.slice('/@fs'.length);
					// outside the folder is vite's own client; server.fs covers the rest
					url = file.startsWith(root + '/') ? file.slice(root.length) : '';
				}
				if (/\/\.(?!well-known\/|vite\/)/.test(url)) {
					res.statusCode = 404;
					res.end('Not found');
					return;
				}
				next();
			});
		}
	};
}

// vite lists every hostname in the certificate
function localhostOnly() {
	return {
		name: 'vserver-urls',
		configureServer(server) {
			const print = server.printUrls;
			server.printUrls = () => {
				server.resolvedUrls.local = server.resolvedUrls.local.filter(url => url.includes('//localhost'));
				print();
			};
		}
	};
}

// vite only reloads for html and imported files; bserver reloads for any change
function reloadOnChange() {
	return {
		name: 'vserver-reload',
		configureServer(server) {
			server.watcher.on('all', (event, file) => {
				// vite swaps stylesheets in place
				if (event === 'change' && file.endsWith('.css')) return;
				server.ws.send({ type: 'full-reload' });
			});
		}
	};
}

export default () => ({
	// 404 for missing pages, rather than falling back to index.html
	appType: 'mpa',
	// a public/ folder is just another folder
	publicDir: false,
	// no node_modules/ left behind in the folder being served
	cacheDir: path.join(os.tmpdir(), 'vserver-vite'),
	plugins: [hideDotfiles(), reloadOnChange(), localhostOnly()],
	server: {
		port: 3000,
		host: true,
		https: SSL_KEY_PATH && SSL_CRT_PATH
			? { key: fs.readFileSync(SSL_KEY_PATH), cert: fs.readFileSync(SSL_CRT_PATH) }
			: undefined,
		allowedHosts: ['.ts.net'],
		// don't serve a parent repo or workspace
		fs: { allow: [process.cwd()] }
	}
});
