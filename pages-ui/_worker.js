const tenant='https://alicemail.alicelabs.space';
export default {
  async fetch(req,env){
    const u=new URL(req.url);
    if(!u.pathname.startsWith('/api/'))return env.ASSETS.fetch(req);
    if(u.origin!==tenant||!env.PRIVATE)return new Response('Acceso privado',{status:403});
    if(!req.headers.get('Cf-Access-Jwt-Assertion'))return new Response('Autenticación requerida',{status:401});
    return env.PRIVATE.fetch(req);
  }
};
