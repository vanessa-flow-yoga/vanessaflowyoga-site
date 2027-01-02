// Requests for the site health monitors. One slow moment must not turn the
// page red, and must never stop the whole audit:
// - a request that times out or drops is tried once more before it counts;
// - each response is read in full inside its own time limit. A response left
//   unread while the timer ran out used to crash the function (HTTP 502,
//   "Health checks are unavailable", 2 Jan 2027);
// - everything ends inside a time budget, so the report is always saved.
// An HTTP error (404, 500…) is a real answer and is not retried.
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))

export function createRequester({fetchImpl=fetch,timeoutMs=4000,retryTimeoutMs=6000,pauseMs=300,retryUntilMs=16000,stopAfterMs=25000}={}){
  const started=Date.now()
  async function once(url,options,limit){
    const left=stopAfterMs-(Date.now()-started)
    if(left<=0)throw Error('Not checked: this run ran out of time')
    const response=await fetchImpl(url,{redirect:'follow',...options,signal:AbortSignal.timeout(Math.min(limit,left))})
    const body=await response.arrayBuffer()
    const copy=new Response([204,205,304].includes(response.status)?null:body,{status:response.status,headers:response.headers})
    // A rebuilt response has no address; checks need the one after redirects.
    Object.defineProperty(copy,'url',{value:response.url})
    return copy
  }
  return async function request(url,options={}){
    try{return await once(url,options,timeoutMs)}
    catch(error){
      if(Date.now()-started+pauseMs>=retryUntilMs)throw error
      await wait(pauseMs)
      try{return await once(url,options,retryTimeoutMs)}
      catch(again){throw Error(`${again.message} (tried twice)`)}
    }
  }
}
