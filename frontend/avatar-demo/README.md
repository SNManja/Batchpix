Run `npm --prefix frontend run dev:avatar` from the repository root and open http://localhost:5174. Add `-- --host 0.0.0.0` for local network testing.
The page stores a single character under `batchpix.avatar.demo.v1` in this origin's local storage. No account or API is required.

To retire this demo, remove this directory and the dev:avatar script in frontend/package.json. Keep frontend/src/avatar for the application.
