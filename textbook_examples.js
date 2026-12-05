(function(root){
  "use strict";
  const cache=new Map();
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function load(family,word){
    const key=String(word).normalize('NFKC').trim().toLowerCase(),letter=/^[a-z]/.test(key)?key[0]:'_';
    if(!cache.has(letter))cache.set(letter,fetch('textbook-examples/'+letter+'.json').then(r=>{if(!r.ok)throw Error('unavailable');return r.json();}).catch(e=>{cache.delete(letter);throw e;}));
    const data=await cache.get(letter);return data[family+'\t'+key]||null;
  }
  function mount(host,family,word){
    if(!host)return;
    host.innerHTML='<details class="workspace-disclosure textbook-examples"><summary>Textbook examples</summary><div class="textbook-example-body"></div></details>';
    const details=host.firstElementChild,body=details.lastElementChild;let loaded=false,busy=false;
    details.addEventListener('toggle',async()=>{
      if(!details.open||loaded||busy)return;busy=true;body.textContent='Loading textbook sources…';
      try{const item=await load(family,word);if(!host.isConnected)return;
        body.innerHTML=item?'<p>Sources containing <strong>'+esc(word)+'</strong>:</p><ul>'+item.records.map(x=>'<li>'+esc(x.title)+(x.location?' · '+esc(x.location):'')+'</li>').join('')+'</ul><p class="hint">Examples from the materials collected for this project. These are source references, not recommended learning years.</p>':'<p>No example available in this collection.</p>';
        loaded=true;
      }catch{body.textContent='Textbook sources could not be loaded. Close and reopen this section to try again.';}
      finally{busy=false;}
    });
  }
  root.HKELE_TEXTBOOK_EXAMPLES=Object.freeze({load,mount});
})(globalThis);
