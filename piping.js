window.fcInches=function(input){
 let s=String(input??'').trim().toUpperCase().replace(',','.').replace(/^NPS\s*/,'').replace(/\s*("|″|IN|PULG)\s*$/,'').replace(/½/g,' 1/2').replace(/¼/g,' 1/4').replace(/¾/g,' 3/4').trim();
 let f=s.match(/^(?:(\d+)[ -]+)?(\d+)\/(\d+)$/);
 let x=f?Number(f[1]||0)+Number(f[2])/Number(f[3]):/^\d+(\.\d+)?$/.test(s)?Number(s):0;
 return Number.isFinite(x)&&x>0?x:0
};
window.fcReadPiping=async function(sb,pid,table){
 const records=[];let last;
 for(;;){
 let query=sb.from(table).select('*').eq('project_id',pid).order('id',{ascending:false}).limit(500);
 if(last!=null)query=query.lt('id',last);
 const {data,error}=await query;if(error)throw error;if(!data.length)return records;
 records.push(...data);last=data[data.length-1].id;
 }
};
window.fcCombine=function(base,live){
 if(!live?.length)return base;
 const key=r=>[r.__line,r.__iso,r.__spool,r.__joint].map(x=>String(x??'').toUpperCase().trim()).join('|');
 let map=new Map(live.map(r=>[key(r),r]));
 let out=base.map(r=>{const k=key(r);if(!r.__joint||!map.has(k))return r;let item=map.get(k);map.delete(k);return {...r,...item}});
 return out.concat([...map.values()])
};
