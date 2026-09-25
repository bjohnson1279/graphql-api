const fs = require('fs');
let c = fs.readFileSync('src/index.ts', 'utf8');

if (!c.includes('fastify')) {
    c = c.replace("const app = express();", `const expressApp = express();\n  const app = expressApp; // temp alias for routes\n`);
    c = c.replace(/app\.listen\(port, \(\) => {([\s\S]*?)}\);/, `
  import fastifyLib from 'fastify';
  import fastifyExpress from '@fastify/express';
  
  const fastify = fastifyLib({ logger: true });
  await fastify.register(fastifyExpress);
  fastify.use(expressApp);
  
  fastify.listen({ port: typeof port === 'string' ? parseInt(port) : port, host: '0.0.0.0' }, () => {
    console.log(\`Fastify wrapper running on port \${port}\`);
    $1
  });
`);
    fs.writeFileSync('src/index.ts', c);
    console.log("Rewrote src/index.ts");
}
