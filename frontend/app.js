import { useState, useEffect } from 'https://cdn.skypack.dev/react';
import ReactDOM from 'https://cdn.skypack.dev/react-dom/client';

function API(path, opts={}){
  const token = localStorage.getItem('st_token');
  const headers = Object.assign({'Content-Type':'application/json'}, opts.headers || {});
  if (token) headers['Authorization'] = 'Bearer ' + token;
  const base = window.__API_BASE__ || '';
  return fetch(base + path, Object.assign({headers}, opts)).then(async r => {
    const txt = await r.text();
    try { return JSON.parse(txt); } catch(e){ return txt; }
  });
}

function App(){
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [email, setEmail] = useState('admin');
  const [password, setPassword] = useState('adminpass');
  const [user, setUser] = useState(JSON.parse(localStorage.getItem('st_user')||'null'));

  useEffect(()=>{ fetchProducts(); },[]);

  async function fetchProducts(){
    try{
      const rows = await API('/api/products', {method:'GET'});
      setProducts(rows || []);
    }catch(err){ console.error(err); }
  }
  function addToCart(p){
    const ex = cart.find(x=>x.id===p.id);
    if (ex) setCart(cart.map(x=> x.id===p.id ? {...x, qty: x.qty+1} : x));
    else setCart([...cart, {...p, qty:1}]);
  }
  async function register(){
    try{ await API('/api/register', {method:'POST', body: JSON.stringify({username: email, password, displayName: email})}); alert('Registered. Now Login.'); }catch(e){ alert('Register error'); }
  }
  async function login(){
    try{
      const res = await API('/api/login', {method:'POST', body: JSON.stringify({username: email, password})});
      localStorage.setItem('st_token', res.token); localStorage.setItem('st_user', JSON.stringify(res.user)); setUser(res.user);
      alert('Logged in');
    }catch(e){ alert('Login failed'); }
  }
  async function checkout(){
    if (!cart.length) return alert('Cart empty');
    const items = cart.map(c=>({productId:c.id, qty:c.qty, price:c.price, discount:0}));
    try{
      const res = await API('/api/checkout', {method:'POST', body: JSON.stringify({items, payments:[{method:'M-PESA', amount: items.reduce((s,i)=>s+i.price*i.qty,0)}]})});
      alert('Sale recorded: ' + (res.sale && res.sale.id));
      setCart([]); fetchProducts();
    }catch(e){ alert('Checkout failed: ' + JSON.stringify(e)); }
  }

  return React.createElement('div',{className:'app'},
    React.createElement('div',{className:'header'},
      React.createElement('div',{className:'logo'}, React.createElement('div',{className:'icon'}, 'ST'), React.createElement('div',null, React.createElement('div',{style:{fontWeight:700}}, 'SalesTracker Pro'), React.createElement('div',{className:'small'}, 'Dark Professional'))),
      React.createElement('div',null,
        user ? React.createElement('div',null, React.createElement('span',{className:'token-pill'}, user.displayName), ' ', React.createElement('button',{className:'btn', onClick:()=>{ localStorage.removeItem('st_token'); localStorage.removeItem('st_user'); setUser(null); }}, 'Logout')) :
        React.createElement('div',null, React.createElement('input',{placeholder:'username','value':email,onInput:e=>setEmail(e.target.value)}), ' ', React.createElement('input',{placeholder:'password','value':password,type:'password',onInput:e=>setPassword(e.target.value)}),
        React.createElement('button',{className:'btn', onClick:login}, 'Login'), ' ', React.createElement('button',{className:'btn', onClick:register}, 'Register'))
      )
    ),
    React.createElement('div',{className:'grid'},
      React.createElement('div', null,
        React.createElement('div',{className:'card'},
          React.createElement('h3',null,'Products'),
          React.createElement('div',{className:'products'}, products.map(p=>React.createElement('div',{key:p.id,className:'product'},
            React.createElement('div',{style:{fontWeight:700}}, p.name),
            React.createElement('div',{className:'small'}, (p.price || 0) + ' ' + (window.__CURRENCY__||'KES') + ' • Stock: ' + (p.stock || 0)),
            React.createElement('div',null, React.createElement('button',{className:'btn', onClick:()=>addToCart(p)}, 'Add to cart'))
          )))
        ),
        React.createElement('div',{className:'card', style:{marginTop:12}},
          React.createElement('h3',null,'Quick Add (sample)'),
          React.createElement('div',{className:'inputs'},
            React.createElement('button',{className:'btn', onClick: async ()=>{ try{ await API('/api/products',{method:'POST', body: JSON.stringify({name:'Sample Item ' + Math.floor(Math.random()*1000), price:120, cost:80, stock:10})}); fetchProducts(); alert('Product added'); }catch(e){alert('Need login to add product')} }}, 'Add sample product (requires auth)')
          )
        )
      ),
      React.createElement('div', null,
        React.createElement('div',{className:'card'},
          React.createElement('h3',null,'Cart'),
          cart.length===0 ? React.createElement('div',null,'Cart is empty') :
            React.createElement('div',null,
              cart.map((c,i)=>React.createElement('div',{key:i, style:{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}},
                React.createElement('div',null, c.name + ' x' + c.qty),
                React.createElement('div', null, React.createElement('button',{className:'btn', onClick:()=>setCart(cart.filter(x=>x!==c))}, 'Remove'))
              )),
              React.createElement('div', {style:{marginTop:10}}, React.createElement('button',{className:'btn', onClick:checkout}, 'Checkout - M-PESA'))
            )
        ),
        React.createElement('div',{className:'card', style:{marginTop:12}},
          React.createElement('h3',null,'Reports'),
          React.createElement('div',null, React.createElement('button',{className:'btn', onClick: async ()=>{ try{ const r = await API('/api/reports/daily', {method:'GET'}); alert('Today totals: ' + JSON.stringify(r.totals)); }catch(e){ alert('Fetch reports failed'); } }}, 'Daily report (requires auth)'))
        )
      )
    ),
    React.createElement('div',{className:'footer'}, 'SalesTracker Pro • Backend: /api • Theme: Dark Professional')
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(React.createElement(App));
