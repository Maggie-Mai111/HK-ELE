(function(root){
  'use strict';
  // One insertion/deletion/substitution or adjacent transposition; no silent correction.
  function oneEdit(a,b){
    if(a===b||Math.abs(a.length-b.length)>1)return false;
    if(a.length===b.length){
      const diff=[];for(let i=0;i<a.length;i++)if(a[i]!==b[i])diff.push(i);
      return diff.length===1 || diff.length===2 && diff[1]===diff[0]+1 && a[diff[0]]===b[diff[1]] && a[diff[1]]===b[diff[0]];
    }
    const [short,long]=a.length<b.length?[a,b]:[b,a];let i=0,j=0,skips=0;
    while(i<short.length && j<long.length){if(short[i]===long[j]){i++;j++;}else{j++;if(++skips>1)return false;}}
    return true;
  }
  root.HKELE_SEARCH_SUGGESTIONS={oneEdit};
})(globalThis);
