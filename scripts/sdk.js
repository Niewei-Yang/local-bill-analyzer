import { createClient } from "@neon/neon-js";
window.connectNeon = (auth, api) => createClient({auth:{url:auth}, dataApi:{url:api}});
