const tenant='https://alicemail.alicelabs.space', independent='https://alicemail.pages.dev';
export default {
  async fetch(req,env){
    const u=new URL(req.url);
    if(u.origin===independent&&['/admin','/admin/'].includes(u.pathname)){
      if(!req.headers.get('Cf-Access-Jwt-Assertion'))return new Response('Autenticación requerida',{status:401});
      return env.ASSETS.fetch(new Request(new URL('/',u),req));
    }
    if(!u.pathname.startsWith('/api/'))return env.ASSETS.fetch(req);
    if(![tenant,independent].includes(u.origin)||!env.PRIVATE)return new Response('Acceso privado',{status:403});
    if(!req.headers.get('Cf-Access-Jwt-Assertion'))return new Response('Autenticación requerida',{status:401});
    return env.PRIVATE.fetch(req);
  }
};
