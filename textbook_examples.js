(function(root){
  "use strict";
  const cache=new Map();
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function load(family,word){
    const key=String(word).normalize('NFKC').trim().toLowerCase(),letter=/^[a-z]/.test(key)?key[0]:'_';
    if(!cache.has(letter))cache.set(letter,fetch('textbook-examples/'+letter+'.json?v=166').then(r=>{if(!r.ok)throw Error('unavailable');return r.json();}).catch(e=>{cache.delete(letter);throw e;}));
    const data=await cache.get(letter);return data[family+'\t'+key]||null;
  }
  function highlight(sentence,word){
    const escaped=String(word).replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    const rx=new RegExp("(^|[^A-Za-z])("+escaped+")(?=$|[^A-Za-z])","gi");
    let out="",last=0;for(const m of sentence.matchAll(rx)){const at=m.index+m[1].length;out+=esc(sentence.slice(last,at))+"<strong>"+esc(m[2])+"</strong>";last=at+m[2].length;}return out+esc(sentence.slice(last));
  }
  function mount(host,family,word){
    if(!host)return;
    host.innerHTML='<section class="workspace-disclosure textbook-examples"><h3>Textbook examples</h3><div class="textbook-example-body" aria-live="polite">Loading examples…</div></section>';
    const body=host.querySelector('.textbook-example-body');
    load(family,word).then(item=>{
      if(!body.isConnected)return;
      const examples=item?.examples||[];
      const render=x=>'<div class="textbook-example"><blockquote><p>'+highlight(x.sentence,word)+'</p></blockquote><cite>'+esc(x.title)+' · '+esc(x.location)+'</cite></div>';
      body.innerHTML=examples.length?render(examples[0])+(examples.length>1?'<details class="textbook-more"><summary>Show more examples</summary>'+examples.slice(1).map(render).join('')+'</details>':''):
        '<p>No verified sentence is available for this word form.</p>'+(item?.records?.length?'<details class="textbook-more"><summary>View source references</summary><ul>'+item.records.map(x=>'<li>'+esc(x.title)+(x.location?' · '+esc(x.location):'')+'</li>').join('')+'</ul></details>':'');
    }).catch(()=>{if(body.isConnected){body.innerHTML='<p>Examples could not be loaded.</p><button type="button">Try again</button>';body.querySelector('button').onclick=()=>mount(host,family,word);}});
  }
  root.HKELE_TEXTBOOK_EXAMPLES=Object.freeze({load,mount});
})(globalThis);
