const {supabaseUrl,publishableKey}=require('../dist/account-config.json');
(async()=>{
 const r=await fetch(supabaseUrl+'/auth/v1/settings',{headers:{apikey:publishableKey}});
 if(!r.ok) return console.log('Auth settings HTTP',r.status);
 const s=await r.json();
 console.log('Auth public settings',JSON.stringify({email:s.external?.email,phone:s.external?.phone,mailAuto:s.mailer_autoconfirm,smsAuto:s.sms_autoconfirm}));
})().catch(()=>console.log('Auth settings unavailable'));
