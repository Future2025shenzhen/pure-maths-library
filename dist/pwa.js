(()=>{
  if(!('serviceWorker' in navigator)||!isSecureContext)return;
  addEventListener('load',()=>{
    navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'})
      .catch(()=>window.dispatchEvent(new Event('pp-install-error')));
  },{once:true});
})();
