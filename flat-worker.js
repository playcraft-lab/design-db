importScripts('sculpt-core.js');onmessage=e=>{try{postMessage({id:e.data.id,U:unfold(e.data.M)})}catch(x){postMessage({id:e.data.id,err:String(x)})}};
