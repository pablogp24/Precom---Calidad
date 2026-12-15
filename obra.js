(()=>{
'use strict';
const q=s=>document.querySelector(s), id=s=>document.getElementById(s), esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const pid=new URLSearchParams(location.search).get('project')||localStorage.getItem('flecap_active_project_v1')||'legacy';
const mod=()=>document.body.dataset.flecapModule==='precom'?'precom':'quality';
const day=(n=0)=>{let d=new Date();d.setDate(d.getDate()+n);return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
const schemas={
 Campo:{TAG:1,Actividad:1,Disciplina:0,Sistema:0,Subsistema:0,IWP:0,Paquete:0,Construcción:'Pendiente|En ejecución|Completa',Calidad:'Pendiente|En proceso de carga en SC|Finalizada',Inspección:'Pendiente|Realizada|Observada',Smart:'Pendiente|Pendiente de firma|Cargado|Firmado',ITR:0,Worley:'Pendiente|Verificado|Observado'},
 Documentos:{TAG:0,Código:1,Título:1,Tipo:'Procedimiento|Instructivo|PIE/ITP|Plan de calidad|RFI|NCR|PNC|Plano|Otro',Revisión:1,Estado:'No enviado|En revisión|Aprobado|Aprobado con comentarios|Rechazado|Respondido|Cerrado|Sin estado',Envío:'date',Respuesta:'date',InEight:0,Transmittal:0,Comentarios:0},
 Cierre:{Sistema:1,Subsistema:1,Tipo:'Dossier|MC|RFC|RFSU|Acta',Número:1,Estado:'Pendiente|En preparación|Presentado|Observado|Firmado',Fecha:'date',Enlace:'url'},
 Punch:{TAG:1,Punch:1,Acción:1},
 ITR:{TAG:1,Registro:1,Resultado:'Pendiente|Aceptado|Observado|Rechazado',Fecha:'date'}
};
for(const s of Object.values(schemas))Object.assign(s,{Responsable:0,Vencimiento:'date',Observaciones:0});
const groups={
 Inicio:['Resumen','Ficha TAG','Buscar','Indicadores'],
 Calidad:['Matriz',...(pid==='rio-tinto-cm6003'?['Avance RC']:[]),'Campo','ITR','Documentos','Nuevo registro','Excel'],
 Piping:['Seguimiento','Trazabilidad'],
 Precomisionado:['Matriz','ITR','Nuevo registro','Excel'],
 'Punch List':['Pendientes','Punch'],
 'Sistemas y cierre':['Preparación de entrega','Sistemas / Actas','Cierre'],
 Informes:['Informe de avance','Parte diario','Últimos 7 días','Dossier'],
 Administración:['Maestro','Historial','Usuarios','Mantenimiento','Configuración','Respaldo']
};
if(pid==='rio-tinto-cm6003')groups.Piping=['Seguimiento y trazabilidad'];
const native={'Matriz':'control','Indicadores':'#flecapCompletionBtn','Nuevo registro':'@newrecord','Excel':'@excel','Seguimiento':'#flecapPipingQualityBtn','Trazabilidad':'#flecapTraceabilityBtn','Pendientes':'punch','Sistemas / Actas':'subactas','Informe de avance':'reportes','Maestro':'maestro','Historial':'auditoria','Usuarios':'@users','Configuración':'@config','Mantenimiento':'@maintenance'};
const titles={Campo:'Construcción y Calidad',Punch:'Evidencias de Punch',ITR:'Inspecciones por TAG',Cierre:'Dossiers y actas'};
const dlg=document.createElement('dialog');dlg.id='fcPanel';document.body.append(dlg);
let view,group,rows=[],filtered=[],stamp='',generation=0,dirty=false,busy=false,scope,access={},user='',page=0;
const filters={},admin=()=>window.PECOM_ROLE==='admin',sb=()=>window.PECOM_SUPABASE;
function guard(){
 if(!sb()||!user||user!==window.PECOM_CURRENT_EMAIL||scope!==mod()||pid!==(localStorage.getItem('flecap_active_project_v1')||'legacy'))throw Error('Volvé a abrir la obra para validar la sesión.');
}
function close(){
 if(busy||dirty&&!confirm('¿Descartar los cambios sin guardar?'))return false;
 dirty=false;generation++;dlg.close();dlg.replaceChildren();return true
}
dlg.oncancel=e=>{e.preventDefault();close()};
addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue=''}});
function show(){
 if(!dlg.open)dlg.showModal();dlg.scrollTop=0;
 document.body.classList.remove('flecap-mobile-menu-open');
 id('flecapMobileMenuBtn')?.setAttribute('aria-expanded','false')
}
function button(t,a='tab'){return '<button type="button" data-fc="'+esc(a)+'">'+esc(t)+'</button>'}
const compact=pid==='rio-tinto-cm6003';
let selectedPunch=null;
function punchLinks(){
 const host=id('punchTable');if(!host||host.fcWatch)return;
 const refresh=()=>host.querySelectorAll('[data-editp]').forEach(b=>{
  const cell=b.closest('tr')?.cells[6];if(!cell||cell.querySelector('.fcProof'))return;
  const link=document.createElement('button');link.type='button';link.className='btn fcProof';link.textContent='Ver evidencias';
  link.onclick=async()=>{if(!window.PECOM_CURRENT_EMAIL||!sb()||access[mod()]==='none')return;const p=state.punches.find(p=>String(p.id)===b.dataset.editp);if(!p)return;
   filters[pid+mod()+'Punch']='';selectedPunch=p;try{await open('Punch List','Punch')}catch(e){alert(e.message)}
  };
  cell.append(document.createElement('br'),link)
 });
 host.fcWatch=new MutationObserver(refresh);host.fcWatch.observe(host,{childList:true,subtree:true});refresh()
}
let dateFrom=day(-6),dateTo=day();
const matrixGroup=()=>mod()==='quality'?'Calidad':'Precomisionado';
function shortcuts(g,items){
 return items.filter(t=>t!==view||!dlg.open).filter(t=>t!=='Nuevo registro'||access[mod()]==='edit').map(t=>button(({Campo:'Actividades por TAG',ITR:'ITR',Punch:'Evidencias',Buscar:'Buscar',Resumen:'Inicio','Juntas y spools':'Juntas y spools','Parte diario':'Por fecha'})[t]||titles[t]||t,'tab'+t)).join('')
}
function precomSummary(tags){
 const systems=new Map();
 for(const t of tags){
  const sys=t.sistema||'Sin sistema',sub=t.subsistema||'Sin subsistema';
  if(!systems.has(sys))systems.set(sys,new Map());
  const subs=systems.get(sys);
  if(!subs.has(sub))subs.set(sub,[]);
  subs.get(sub).push(t);
 }
 const counts=list=>{const p=progressForTags(list);return p.total?p.done+' / '+p.total:'Sin registros'};
 return '<h3>Avance de Precomisionado</h3><p>Registros realizados o presentados sobre el total asignado</p>'+
 (Array.from(systems,([sys,subs])=>'<details style="padding:10px 0;border-bottom:1px solid #66889955"><summary style="cursor:pointer;overflow-wrap:anywhere">'+esc(sys)+' · <b>'+counts([...subs.values()].flat())+'</b></summary>'+
 Array.from(subs,([sub,list])=>'<div style="padding:8px 12px;overflow-wrap:anywhere">'+esc(sub)+' · '+counts(list)+'</div>').join('')+'</details>').join('')||'<p>Sin TAG de Precomisionado cargados.</p>');
}
function compactHeader(){
 const sets={Inicio:['Buscar','Indicadores'],Calidad:['Matriz','Avance RC','ITR','Campo'],Precomisionado:['Matriz','ITR'],Informes:['Parte diario',smartQuality()?'Informe ejecutivo':'Informe de avance','Dossier']};
 const tabs=sets[group]||groups[group];
 const label=({'Parte diario':'Informes por fecha',Resumen:'Inicio',Campo:'Actividades por TAG'})[view]||titles[view]||view;
 dlg.innerHTML='<div class="fcHead"><div><small>CM6003 · '+matrixGroup()+'</small><h2>'+esc(label)+'</h2></div>'+button('Cerrar','close')+'</div><div class="fcBar">'+shortcuts(group,tabs.filter(t=>t!==view))+'</div><div role="status" id="fcStatus"></div><div id="fcBody"></div>';
 show()
}
function header(){
 if(compact)return compactHeader();
 dlg.innerHTML='<div class="fcHead"><div><small>FLECAP · '+esc(pid)+' / '+(scope==='quality'?'Calidad':'Precomisionado')+'</small><h2>'+esc(titles[view]||view)+'</h2></div>'+button('Cerrar','close')+'</div><div class="fcBar">'+groups[group].filter(t=>admin()||!['Usuarios','Maestro','Configuración','Historial','Respaldo'].includes(t)&& (t!=='Nuevo registro'||access[scope]==='edit')).map(t=>button(titles[t]||t,'tab'+t)).join('')+'</div><div role="status" id="fcStatus"></div><div id="fcBody"></div>';show()
}
function error(e){id('fcStatus').textContent=/fetch|network|offline/i.test(e.message)?'Sin conexión al servidor. Conservá esta ventana abierta y verificá la red.':e.message}
async function readAll(table='fc_obra',photos=false,kind=null){
 const seq=generation,owner=user,moduleName=scope;
 let out=[];
 for(let i=0;;){
 guard();
 if(seq!==generation||owner!==user||scope!==moduleName)throw Error('Consulta cancelada');
 let query=sb().from(table).select(photos?'*':'id,kind,data,version,updated_at,author').eq('project_id',pid).eq('module',moduleName);
 if(table==='fc_obra'&&!kind)query=query.neq('kind','Equipos');
 if(kind)query=query.eq('kind',kind);
 const r=await query.order('id').order('version').range(i,i+(photos?9:999));
 if(seq!==generation||owner!==user||scope!==moduleName)throw Error('Consulta cancelada');
 if(r.error)throw r.error;if(!r.data.length)break;out.push(...r.data);i+=r.data.length
 }return out
}
async function open(g,t){
 if(!close())return;
 if(['Calidad','Precomisionado','Piping'].includes(g)){
 const m=g==='Precomisionado'?'precom':'quality';
 if(mod()!==m){await window.fcSelectModule(m);if(mod()!==m)return}
 }
 group=g;view=t||groups[g][0];scope=mod();page=0;
 if(smartQuality()&&view==='Informe de avance')view='Informe ejecutivo';
 if(compact&&g==='Piping')return openTracking();
 if(native[view]&&t){
 if(view==='Indicadores'&&scope==='precom'&&window.FLECAP_OPEN_PRECOM_HOME){window.FLECAP_OPEN_PRECOM_HOME();return}
 if(view==='Usuarios'){id('configBtn')?.click();setTimeout(()=>id('configUsersPermissionsBtn')?.click(),180);return}
 const a=native[view],b=a.startsWith('#')?q(a):a.startsWith('@')?q('.fm-menu [data-action="'+a.slice(1)+'"]'):q('#nav [data-page="'+a+'"]');
 if(b&&!b.disabled){b.click();document.body.classList.remove('flecap-mobile-menu-open')}else alert('Acción no disponible para este usuario.');
 return
 }
 if(native[view])view=g;
 header();
 if(compact&&g==='Administración'&&view===g){id('fcBody').textContent='Seleccioná una herramienta de administración.';return}
 if(view===g){
 const explain={'Calidad':'Matriz de registros, inspecciones y seguimiento documental por TAG.',Precomisionado:'Registros y pruebas por sistema y subsistema.',Piping:'Seguimiento por línea, pulgadas y curva S. Trazabilidad por junta e isométrico.','Punch List':'Abrí Pendientes para gestionar los Punch A, B y C. Vinculá el registro fotográfico en Evidencias de Punch.','Sistemas y cierre':'Seguimiento de dossiers, actas RFC y RFSU.',Informes:'Los cortes diarios y semanales muestran la última actualización de los registros de seguimiento.',Administración:'Gestión de permisos, maestros y respaldos del módulo activo.'};
 id('fcBody').textContent=pipingError&&g==='Piping'?pipingError:explain[g];return}
 const seq=generation;id('fcStatus').textContent='Actualizando registros…';
 try{
 guard();
 const smart=smartQuality();
 const onlySC=smart&&['Informe ejecutivo','Avance RC','ITR'].includes(view);
 const needSC=smart&&!['Respaldo','Documentos','Punch'].includes(view);
 const kind=Object.hasOwn(schemas,view)?view:null;
 const [base,sc,lines,cut]=await Promise.all([
  onlySC?[]:readAll('fc_obra',false,kind),
  needSC?readAll('fc_sc_tasks'):[],
  smart&&view==='Buscar'?getLines():[],
  smart&&['Avance RC','Resumen','ITR','Informe ejecutivo'].includes(view)?latestCut():null
 ]);
 if(seq!==generation)return;
 guard();
 plannedLines=lines;sharedRC=cut;
 if(needSC)refreshSmartMatrix(sc);
 rows=smart?base.filter(r=>r.kind!=='ITR'):base;
 for(const r of sc){
  r.data.Resultado=closed(r.data)?'Realizado':'Pendiente';
  r.sc=true;rows.push(r);
 }
 prepare();stamp=new Date().toLocaleTimeString('es-AR');
 id('fcStatus').textContent='Última consulta · '+stamp+(pipingError?' · '+pipingError:'');
 if(view==='Respaldo'){id('fcBody').innerHTML='<p>Seguimiento de obra del módulo activo, con versiones y fotos.</p>'+button('Descargar JSON','backup');return}
 render()
 }catch(e){if(seq===generation){error(e);id('fcBody').innerHTML=button('Reintentar','reload')}}
}
const due=d=>d.Vencimiento;
function alertOf(d){
 if(d.Calidad==='Sin verificar')return 'Revisar vínculo Smart';
 if(d.Construcción==='Completa'&&d.Calidad!=='Finalizada')return 'Falta liberación';
 if(d.Calidad==='Finalizada'&&d.Smart==='Pendiente')return 'Falta carga SC';
 if(d.Smart==='Pendiente de firma')return 'Falta firma';
 if(due(d)&&due(d)<day()&&!['Cerrado','Firmado','Aprobado','Respondido','Entregado'].includes(d.Estado)&&!(d.Calidad==='Finalizada'&&d.Smart==='Firmado'))return 'Vencido';
 return ''
}
const o3Master=[["CWP-2101-AAR-RSD-001","Issued","Train 1 - Lithium Adsorption Building & Filtration Building","0","2101","AAR"],["CWP-2101-MME-EQU-001","Issued","Equipment  - Inside building","0","2101","MME"],["CWP-2101-MME-EQU-002","Issued","Equipment  - Outside building- includes prefab tanks","0","2101","MME"],["CWP-2101-MME-HVC-001","Issued","HVAC (Duct work, air handling units, and other HVAC equipment)","0","2101","MME"],["CWP-2101-MME-MIN-001","Issued","Module interconnection inside building - Piping","0","2101","MME"],["CWP-2101-MME-MIN-002","Issued","Pipe Rack (4252) to Module (2101) Interconnect","0","2101","MME"],["CWP-2101-MME-MSE-001","Issued","Module setting inside building (Eurodia Skids/Pipe Racks)","0","2101","MME"],["CWP-2101-PPI-AGP-001","Issued","A/G Pipe - Outside Building","0","2101","PPI"],["CWP-2101-PPI-AGP-003","Ready For Review","A/G Pipe (FW Elements)","0","2101","PPI"],["CWP-2101-PPI-AGP-004","Issued","A/G pipe - Insulation","0","2101","PPI"],["CWP-2101-PPI-AGP-005","Issued","Pipe Rack Interconnect Piping","0","2101","PPI"],["CWP-2101-PPI-AGP-006","Issued","Pipe Rack Interconnect Piping Insulation","0","2101","PPI"],["CWP-2101-SSS-STR-001","Issued","Steel Structure - outside building - Minor Steel / Ferigutti Platform","0","2101","SSS"],["CWP-2101-SSS-STR-002","Issued","Steel Structure - Adsorption Building and Filtration Building Erection & Installation","0","2101","SSS"],["CWP-2102-SSS-MCO-001","Initialized","Module carryover work inside building (Steel)","","2102","SSS"],["CWP-2102-AAR-RSD-001","Approved","Train 2 - Filtration & Lithium Adsorption Building - Roofing, Siding and Doors Installation","0","2102","AAR"],["CWP-2102-MME-EQU-001","Initialized","Equipment  - Inside building","","2102","MME"],["CWP-2102-MME-EQU-002","Initialized","Equipment  - Outside building- includes prefab tanks","","2102","MME"],["CWP-2102-MME-HVC-001","Initialized","HVAC (Duct work, air handling units, and other HVAC equipment)","","2102","MME"],["CWP-2102-MME-MIN-001","Initialized","Module interconnection inside building - Piping","","2102","MME"],["CWP-2102-MME-MIN-002","Initialized","Pipe Rack (4256) to Module (2102) Interconnect","","2102","MME"],["CWP-2102-MME-MSE-001","Approved","Module setting inside building (Eurodia Skids/Pipe Racks)","0","2102","MME"],["CWP-2102-PPI-AGP-001","Initialized","A/G Pipe - Outside Building","","2102","PPI"],["CWP-2102-PPI-AGP-004","Initialized","A/G pipe - Insulation","","2102","PPI"],["CWP-2102-PPI-AGP-002","Initialized","Pipe Rack Interconnect Piping","","2102","PPI"],["CWP-2102-PPI-AGP-003","Initialized","Pipe Rack Interconnect Piping Insulation","","2102","PPI"],["CWP-2102-PPI-AGP-005","Initialized","A/G Pipe (FW Elements)","","2102","PPI"],["CWP-2102-PPI-UGP-001","Initialized","U/G Pipe  -Process system (Brine & Water)","","2102","PPI"],["CWP-2102-SSS-STR-001","Initialized","Steel Structure - outside building - Minor Steel / Ferigutti Platform","","2102","SSS"],["CWP-2102-SSS-STR-002","Issued","Steel Structure - Adsorption Building and Filtration Building Erection & Installation - Train 2","0","2102","SSS"],["CWP-2201-AAR-RSD-001","Issued","Membrane Building Train 1 - Roofing, Siding and Doors Installation","0","2201","AAR"],["CWP-2201-MME-EQU-001","Issued","Equipment  - inside building","0","2201","MME"],["CWP-2201-MME-EQU-002","Issued","Equipment  - outside building, including tanks","0","2201","MME"],["CWP-2201-MME-EQU-003","Issued","Equipment - Compressor Area Including Tanks","0","2201","MME"],["CWP-2201-MME-HVC-001","Approved","HVAC (Duct work, air handling units, and other HVAC equipment)","0","2201","MME"],["CWP-2201-MME-MIN-001","Issued","Module interconnection inside building - Piping","0","2201","MME"],["CWP-2201-MME-MSE-001","Issued","Module setting inside building - Skids / Pipe Rack","","2201","MME"],["CWP-2201-PPI-AGP-001","Issued","AG Piping - Compressor Area","0","2201","PPI"],["CWP-2201-PPI-AGP-002","Issued","A/G Piping - Inside Building","0","2201","PPI"],["CWP-2201-PPI-AGP-003","Ready For Review","A/G Pipe  (FW Elements) Outside Building Including Hydrants","","2201","PPI"],["CWP-2201-PPI-AGP-004","Ready For Review","A/G pipe - Insulation (Including Pipe Rack Interconnects)","","2201","PPI"],["CWP-2201-SSS-STR-001","Ready For Review","Steel Structure - outside building - Minor Steel / Ferigutti Platform","","2201","SSS"],["CWP-2201-SSS-STR-002","Issued","Steel Structure - Membranes HPRO Building Erection & Installation Train 1","0","2201","SSS"],["CWP-2202-AAR-RSD-001","Approved","Membrane Building Train 2 - Roofing, Siding and Doors Installation","0","2202","AAR"],["CWP-2202-MME-EQU-001","Initialized","Equipment  - inside building","","2202","MME"],["CWP-2202-MME-EQU-002","Issued","Equipment  - outside building, includes tanks","0","2202","MME"],["CWP-2202-MME-EQU-003","Initialized","Equipment - Compressor Area Including Tanks","","2202","MME"],["CWP-2202-MME-HVC-001","Initialized","HVAC (Duct work, air handling units, and other HVAC equipment)","","2202","MME"],["CWP-2202-MME-MIN-001","Initialized","Module interconnection inside building - Piping","","2202","MME"],["CWP-2202-MME-MSE-001","Initialized","Module setting inside building - Skids / Pipe Rack","","2202","MME"],["CWP-2202-PPI-AGP-001","Initialized","AG Piping - Compressor Area","","2202","PPI"],["CWP-2202-PPI-AGP-002","Initialized","A/G Piping inside the building","","2202","PPI"],["CWP-2202-PPI-AGP-003","Initialized","A/G Pipe  (FW Elements) Outside Building Including Hydrants","","2202","PPI"],["CWP-2202-PPI-AGP-004","Initialized","A/G pipe - Insulation (Including Pipe Rack Interconnects)","","2202","PPI"],["CWP-2202-SSS-STR-001","Initialized","Steel Structure - outside building - Minor Steel / Ferigutti Platform","","2202","SSS"],["CWP-2202-SSS-STR-002","Issued","Steel Structure - Membranes HPRO Building Erection & Installation Train 2","0","2202","SSS"],["CWP-2301-MME-EQC-001","Ready For Review","Critical Equipment /Assembly","0","2301","MME"],["CWP-2301-MME-EQU-001","Initialized","Equipment  - Includes Pumps, Air receiver and Tanks","","2301","MME"],["CWP-2301-PPI-AGP-001","Ready For Review","A/G Pipe","0","2301","PPI"],["CWP-2301-SSS-MSE-001","Initialized","Misc Steel","","2301","SSS"],["CWP-2302-MME-EQC-001","Initialized","Critical Equipment /Assembly","","2302","MME"],["CWP-2302-MME-EQU-001","Initialized","Equipment  - Includes Pumps, Air receiver and Tanks","","2302","MME"],["CWP-2302-PPI-AGP-001","Initialized","A/G Pipe","","2302","PPI"],["CWP-2302-PPI-AGP-002","Initialized","A/G pipe - Insulation","","2302","PPI"],["CWP-2302-SSS-MSE-001","Initialized","Misc Steel","","2302","SSS"],["CWP-2401-AAR-RSD-001","Approved","Brine Softening Building Train 1 - Roofing, Siding and Doors Installation","0","2401","AAR"],["CWP-2401-MME-EQS-001","Ready For Review","Brine Softening Vendor Equipment","","2401","MME"],["CWP-2401-MME-EQU-002","Initialized","Miscellaneous Equipment","","2401","MME"],["CWP-2401-MME-HVC-001","Initialized","HVAC (Duct work, air handling units, and other HVAC equipment)","","2401","MME"],["CWP-2401-PPI-AGP-001","In Development","A/G Pipe - Inside Building","","2401","PPI"],["CWP-2401-PPI-AGP-002","In Development","Pipe insulation","","2401","PPI"],["CWP-2401-PPI-AGP-003","In Development","A/G Pipe (FW Elements)","","2401","PPI"],["CWP-2401-SSS-MSE-001","Ready For Review","Misc Steel","","2401","SSS"],["CWP-2401-SSS-STR-001","Initialized","Steel Structure - Building","","2401","SSS"],["CWP-2402-AAR-RSD-001","Approved","Building Roofing and Siding Installation - Brine Softening Building Train 2","0","2402","AAR"],["CWP-2402-MME-EQS-001","Initialized","Brine Softening Vendor Equipment","","2402","MME"],["CWP-2402-MME-EQU-002","Initialized","Miscellaneous Equipment","","2402","MME"],["CWP-2402-MME-HVC-001","Initialized","HVAC (Duct work, air handling units, and other HVAC equipment)","","2402","MME"],["CWP-2402-PPI-AGP-001","Initialized","A/G Pipe","","2402","PPI"],["CWP-2402-PPI-AGP-002","Initialized","Pipe insulation","","2402","PPI"],["CWP-2402-PPI-AGP-003","Initialized","A/G Pipe (FW Elements)","","2402","PPI"],["CWP-2402-SSS-MSE-001","Initialized","Misc Steel","","2402","SSS"],["CWP-2402-SSS-STR-001","Initialized","Steel Structure - Building","","2402","SSS"],["CWP-2601-MME-EQU-001","Approved","Equipment - Modules","0","2601","MME"],["CWP-2601-MME-EQU-002","Ready For Review","Equipment - Refining Building","0","2601","MME"],["CWP-2601-PPI-AGP-001","Ready For Review","A/G Piping - Outside Building","","2601","PPI"],["CWP-2601-PPI-AGP-002","In Development","A/G Piping - Inside Building","","2601","PPI"],["CWP-2601-PPI-AGP-003","In Development","A/G Pipe  (FW Elements) Outside Building Includes Hydrants","","2601","PPI"],["CWP-2601-PPI-AGP-004","In Development","A/G pipe - Insulation","","2601","PPI"],["CWP-2601-SSS-MSE-001","Ready For Review","Misc Steel  outside building","0","2601","SSS"],["CWP-2601-SSS-STR-001","In Development","Steel Structure - outside of Building","","2601","SSS"],["CWP-2601-SSS-STR-002","Initialized","Steel Structure - Building","","2601","SSS"],["CWP-2602-MME-EQU-001","Initialized","Equipment - Modules","","2602","MME"],["CWP-2602-MME-EQU-002","Initialized","Equipment - Refining Building","","2602","MME"],["CWP-2602-PPI-AGP-001","Initialized","AG Piping - Compressor Area","","2602","PPI"],["CWP-2602-PPI-AGP-002","Initialized","A/G Piping - Inside Building","","2602","PPI"],["CWP-2602-PPI-AGP-003","Initialized","A/G Pipe  (FW Elements) Outside Building Including Hydrants","","2602","PPI"],["CWP-2602-PPI-AGP-004","In Development","A/G pipe - Insulation","","2602","PPI"],["CWP-2602-SSS-MSE-001","Initialized","Misc Steel  outside building","","2602","SSS"],["CWP-2602-SSS-STR-001","Initialized","Steel Structure - outside of Building","","2602","SSS"],["CWP-2602-SSS-STR-002","Initialized","Steel Structure - Building","","2602","SSS"],["CWP-2701-AAR-RSD-001","Initialized","Building Roofing and Siding","","2701","AAR"],["CWP-2701-MME-EQU-001","Initialized","Equipment  -bottom \"half\"","","2701","MME"],["CWP-2701-MME-HVC-001","Initialized","HVAC (Duct work, air handling units, and other HVAC equipment)","","2701","MME"],["CWP-2701-PPI-AGP-001","Initialized","A/G Pipe","","2701","PPI"],["CWP-2701-SSS-MSE-001","Initialized","Misc Steel","","2701","SSS"],["CWP-2701-SSS-STR-001","Initialized","Steel Structure drying & micronizing bottom \"half\"","","2701","SSS"],["CWP-2701-SSS-STR-003","Ready For Review","Steel structure- storage area","","2701","SSS"],["CWP-2702-AAR-RSD-001","Initialized","Building Roofing and Siding","","2702","AAR"],["CWP-2702-MME-EQU-001","Initialized","Equipment  -bottom \"half\"","","2702","MME"],["CWP-2702-MME-HVC-001","Initialized","HVAC (Duct work, air handling units, and other HVAC equipment)","","2702","MME"],["CWP-2702-PPI-AGP-001","Initialized","A/G Pipe","","2702","PPI"],["CWP-2702-PPI-FPS-003","Initialized","Fire Protection Services","","2702","PPI"],["CWP-2702-SSS-MSE-001","Initialized","Misc Steel","","2702","SSS"],["CWP-2702-SSS-STR-001","Initialized","Steel Structure drying & micronizing bottom \"half\"","","2702","SSS"],["CWP-2702-SSS-STR-003","Initialized","Steel structure- storage area","","2702","SSS"],["CWP-2801-AAR-RSD-001","Initialized","Building Roofing and Siding","","2801","AAR"],["CWP-2801-MME-EQU-001","Initialized","Equipment  outside building","","2801","MME"],["CWP-2801-MME-EQU-002","Initialized","Truck Weigh Station","","2801","MME"],["CWP-2801-MME-EQU-003","Initialized","Equipment - inside building","","2801","MME"],["CWP-2801-PPI-AGP-001","Initialized","A/G Pipe","","2801","PPI"],["CWP-2801-PPI-AGP-003","Initialized","A/G Pipe (FW Elements)","","2801","PPI"],["CWP-2801-SSS-MSE-001","Ready For Review","Misc Steel","","2801","SSS"],["CWP-2801-SSS-STR-001","Ready For Review","Steel Structure - Building","","2801","SSS"],["CWP-2871-AAR-RSD-001","Initialized","Building Roofing and Siding","","2871","AAR"],["CWP-2871-MME-EQU-001","Initialized","Soda Ash Container Unloading - Vendor","","2871","MME"],["CWP-2871-MME-EQU-002","Initialized","Soda Ash Handling Equipment - Vendor","","2871","MME"],["CWP-2871-MME-EQU-003","Initialized","Miscellaneous Equipment","","2871","MME"],["CWP-2871-MME-HVC-001","Initialized","HVAC (Duct work, air handling units, and other HVAC equipment)","","2871","MME"],["CWP-2871-PPI-AGP-001","In Development","A/G Pipe","","2871","PPI"],["CWP-2871-PPI-AGP-002","In Development","A/G pipe - Insulation","","2871","PPI"],["CWP-2871-PPI-AGP-003","In Development","A/G Pipe (FW Elements)","","2871","PPI"],["CWP-2871-SSS-STR-001","Initialized","Steel Structure  -Building","","2871","SSS"],["CWP-2871-SSS-STR-002","Initialized","Steel Structure - Tanks area","","2871","SSS"],["CWP-2872-MME-EQU-001","Initialized","Equipment - Rotating Equipment","","2872","MME"],["CWP-2872-MME-EQU-002","Initialized","Equipment tank area","","2872","MME"],["CWP-2872-MME-EQU-003","Initialized","Equipment /Assembly inside building","","2872","MME"],["CWP-2872-PPI-AGP-001","Initialized","A/G Pipe","","2872","PPI"],["CWP-2875-MME-EQU-001","Ready For Review","Equipment - Includes Pumps & Tanks","0","2875","MME"],["CWP-2875-PPI-AGP-001","Initialized","A/G Pipe","","2875","PPI"],["CWP-2875-SSS-MSE-001","Ready For Review","Misc Steel","","2875","SSS"],["CWP-4212-AAR-RSD-001","Approved","Building Roofing and Siding - Steam Boiler Building Train 1","0","4212","AAR"],["CWP-4212-MME-EQU-001","Initialized","Steam Boiler Vendor Equipment","","4212","MME"],["CWP-4212-MME-EQU-002","Initialized","Miscellaneous Equipment","","4212","MME"],["CWP-4212-PPI-AGP-002","Initialized","A/G Pipe","","4212","PPI"],["CWP-4212-SSS-STR-001","Ready For Review","Steel Structure Erection & Installation - Steam Boiler Building Train 1","","4212","SSS"],["CWP-4214-AAR-RSD-001","Approved","Steam Boiler Building Train 2 - Roofing, Siding and Doors Installation","0","4214","AAR"],["CWP-4214-MME-EQU-001","Initialized","Steam Boiler Vendor Equipment","","4214","MME"],["CWP-4214-MME-EQU-002","Initialized","Miscellaneous Equipment","","4214","MME"],["CWP-4214-PPI-AGP-002","Initialized","A/G Pipe","","4214","PPI"],["CWP-4250-SSS-STR-001","Ready For Review","Pipe Rack","","4250","SSS"],["CWP-4250-PPI-AGP-002","In Development","Pipe Rack Interconnect Piping Insulation","","4250","PPI"],["CWP-4250-PPI-AGP-001","In Development","Pipe Rack Interconnect Piping","","4250","PPI"],["CWP-4251-SSS-STR-001","Ready For Review","Pipe Rack","","4251","SSS"],["CWP-4251-PPI-AGP-002","In Development","Pipe Rack Interconnect Piping Insulation","","4251","PPI"],["CWP-4251-PPI-AGP-001","In Development","Pipe Rack Interconnect Piping","","4251","PPI"],["CWP-4252-SSS-STR-001","Approved","Pipe Rack","0","4252","SSS"],["CWP-4252-PPI-AGP-002","In Development","Pipe Rack Interconnect Piping Insulation","","4252","PPI"],["CWP-4252-PPI-AGP-001","In Development","Pipe Rack Interconnect Piping","","4252","PPI"],["CWP-4254-SSS-STR-001","Approved","Pipe Rack","0","4254","SSS"],["CWP-4254-PPI-AGP-002","In Development","Pipe Rack Interconnect Piping Insulation","","4254","PPI"],["CWP-4254-PPI-AGP-001","In Development","Pipe Rack Interconnect Piping","","4254","PPI"],["CWP-4255-SSS-STR-001","Approved","Pipe Rack","0","4255","SSS"],["CWP-4255-PPI-AGP-002","In Development","Pipe Rack Interconnect Piping Insulation","","4255","PPI"],["CWP-4255-PPI-AGP-001","In Development","Pipe Rack Interconnect Piping","","4255","PPI"],["CWP-4256-SSS-STR-001","Ready For Review","Pipe Rack","","4256","SSS"],["CWP-4256-PPI-AGP-002","In Development","Pipe Rack Interconnect Piping Insulation","","4256","PPI"],["CWP-4256-PPI-AGP-001","In Development","Pipe Rack Interconnect Piping","","4256","PPI"],["CWP-4257-SSS-STR-001","Ready For Review","Pipe Rack","","4257","SSS"],["CWP-4257-PPI-AGP-002","In Development","Pipe Rack Interconnect Piping Insulation","","4257","PPI"],["CWP-4257-PPI-AGP-001","In Development","Pipe Rack Interconnect Piping","","4257","PPI"],["CWP-4258-SSS-STR-001","Ready For Review","Pipe Rack","","4258","SSS"],["CWP-4258-PPI-AGP-002","In Development","Pipe Rack Interconnect Piping Insulation","","4258","PPI"],["CWP-4258-PPI-AGP-001","In Development","Pipe Rack Interconnect Piping","","4258","PPI"],["CWP-4301-SSS-MSE-003","Initialized","Pipe Rack","","4301","SSS"],["CWP-4301-SSS-STR-003","Ready For Review","Pipe Rack","","4301","SSS"],["CWP-4301-MME-EQR-001","Initialized","Equipment  - Rotating Equipment","","4301","MME"],["CWP-4301-MME-EQS-001","Initialized","Equipment  - Static Equipment","","4301","MME"],["CWP-4301-PPI-AGP-001","Initialized","A/G Pipe","","4301","PPI"],["CWP-4301-PPI-AGP-003","Initialized","A/G Pipe (FW Elements)","","4301","PPI"],["CWP-4301-PPI-AGP-004","In Development","Pipe Rack Interconnect Piping","","4301","PPI"],["CWP-5110-PPI-AGP-001","Initialized","A/G Pipe","","5110","PPI"],["CWP-5110-PPI-AGP-003","Initialized","A/G Pipe (FW Elements)","","5110","PPI"],["CWP-5120-AAR-RSD-002","Approved","Architectural- Warehouse Building and Office Installation","0","5120","AAR"],["CWP-5120-AAR-RSD-003","Approved","Process Plant Maintenance Workshop & Office - Building Exterior Installation","0","5120","AAR"],["CWP-5120-MME-HVC-001","Initialized","HVAC (Duct work, air handling units, and other HVAC equipment)","","5120","MME"],["CWP-5120-PPI-AGP-003","Initialized","A/G Pipe (FW Elements)","","5120","PPI"],["CWP-5120-PPI-FPS-001","Initialized","Fire Protection System","","5120","PPI"],["CWP-5120-SSS-STR-001","Approved","Steel Structure Installation - Workshop","0","5120","SSS"],["CWP-5120-SSS-STR-002","In Development","Steel Structure -Warehouse Site Erection","0","5120","SSS"],["CWP-2101-SSS-MCO-001","Issued","Module carryover work inside building (Steel)","","2101","SSS"],["CWP-2101-PPI-AGP-007","Issued","A/G Pipe - Inside Building","0","2101","PPI"],["CWP-2102-PPI-AGP-006","Initialized","A/G Pipe - Inside Building","","2102","PPI"],["CWP-2101-SSS-STR-003","Issued","Steel Structure- Pipe Rack","0","2101","SSS"],["CWP-2102-SSS-STR-003","Initialized","Steel Structure- Pipe Rack","","2102","SSS"],["CWP-2202-JIC-IIN-002","Initialized","Instrument Field Installation - Shelton Scope","","2202","JIC"],["CWP-2301-MME-MIN-002","Initialized","Pipe Rack to Module Interconnect","","2301","MME"],["CWP-2301-MME-MSE-001","Initialized","Module Setting","","2301","MME"],["CWP-2301-PPI-AGP-002","In Development","A/G pipe - Insulation","","2301","PPI"],["CWP-2301-SSS-MCO-001","Initialized","Module carryover work inside building (Structural)","","2301","SSS"],["CWP-2302-MME-MIN-002","Initialized","Pipe Rack to Module Interconnect","","2302","MME"],["CWP-2302-MME-MSE-001","Initialized","Module Setting","","2302","MME"],["CWP-2302-SSS-MCO-001","Initialized","Module carryover work inside building (Structural)","","2302","SSS"],["CWP-2601-MME-MIN-002","Initialized","Pipe Rack to Module Interconnect","","2601","MME"],["CWP-2601-MME-MSE-001","Ready For Review","Module Setting","","2601","MME"],["CWP-2601-PPI-MCO-001","In Development","Module carryover work inside building (Pipe) - JORDPROXA","","2601","PPI"],["CWP-2601-SSS-MCO-001","Initialized","Module carryover work - Removal of Transport Supports, Sea Fastening, Grillage and Temp Pipe Supports","","2601","SSS"],["CWP-2602-MME-MIN-002","Initialized","Pipe Rack to Module Interconnect","","2602","MME"],["CWP-2602-MME-MSE-001","Initialized","Module Setting","","2602","MME"],["CWP-2602-SSS-MCO-001","Initialized","Module carryover work inside building (Structural)","","2602","SSS"],["CWP-2872-MME-HVC-001","Initialized","HVAC (Duct work, air handling units, and other HVAC equipment)","","2872","MME"],["CWP-2872-PPI-AGP-002","In Development","A/G Pipe - Insulation","","2872","PPI"],["CWP-2872-PPI-AGP-003","Initialized","A/G Pipe (FW Elements Including Hydrants and Hose Stations)","","2872","PPI"],["CWP-4212-PPI-AGP-001","Initialized","A/G Pipe","","4212","PPI"],["CWP-4212-PPI-AGP-003","Initialized","A/G Pipe (FW Elements Including Hydrants and Hose Stations)","","4212","PPI"],["CWP-4212-PPI-UGP-001","Initialized","Under Ground Piping","","4212","PPI"],["CWP-4212-SSS-MSE-001","Initialized","Miscellaneous Steel","","4212","SSS"],["CWP-4214-PPI-AGP-001","Initialized","A/G Pipe","","4214","PPI"],["CWP-4214-PPI-AGP-003","Initialized","A/G Pipe (FW Elements Including Hydrants and Hose Stations)","","4214","PPI"],["CWP-4214-PPI-UGP-001","Initialized","Under Ground Piping","","4214","PPI"],["CWP-4214-SSS-MSE-001","Initialized","Miscellaneous Steel","","4214","SSS"],["CWP-4301-PPI-AGP-005","In Development","Pipe Rack Interconnect Piping Insulation","","4301","PPI"],["CWP-5110-MME-HVC-001","Initialized","HVAC (Duct work, air handling units, and other HVAC equipment)","","5110","MME"],["CWP-4214-SSS-STR-001","In Development","Steel Structure Erection & Installation - Steam Boiler Building Train 2","","4214","SSS"],["CWP-2201-PPI-AGP-005","Approved","A/G Piping - Outside Building (Including Pipe Rack Interconnects)","0","2201","PPI"],["CWP-2202-PPI-AGP-005","Initialized","A/G Piping - Outside Building (Including Pipe Rack Interconnects)","","2202","PPI"],["CWP-2301-PPI-AGP-003","Ready For Review","A/G Pipe - Inside Building","","2301","PPI"],["CWP-2302-PPI-AGP-003","Initialized","A/G Pipe - Inside Building","","2302","PPI"],["CWP-2801-PPI-UGP-001","Initialized","Under Ground Piping","","2801","PPI"],["CWP-2875-PPI-AGP-002","Initialized","A/G pipe - Insulation","","2875","PPI"],["CWP-5120-PPI-AGP-002","Initialized","A/G Pipe - Outside Building","","5120","PPI"],["CWP-2701-PPI-FPS-001","Initialized","Fire Protection Services","","2701","PPI"],["CWP-2201-MME-MSE-002","Ready For Review","Shelton Platforms Pre-Assembly and Installation","","2201","MME"],["CWP-2201-SSS-STR-003","Ready For Review","Steel Structure - Pipe Rack Module Setting","","2201","SSS"],["CWP-2202-MME-MSE-002","Initialized","Shelton Platforms Pre-Assembly and Installation","","2202","MME"],["CWP-2801-MME-HVC-001","Initialized","E-Room HVAC and other HVAC Systems","","2801","MME"],["CWP-4212-MME-HVC-001","Initialized","E-Room HVAC and other HVAC Systems","","4212","MME"],["CWP-4214-MME-HVC-001","Initialized","E-Room HVAC and other HVAC Systems","","4214","MME"],["CWP-2501-EEE-EEQ-002","Initialized","Electrical Equipment - Jord Proxa Area","","2501","EEE"],["CWP-2501-MME-EQU-001","Ready For Review","Equipment - Modules","","2501","MME"],["CWP-2501-MME-EQU-002","Initialized","Equipment - Carbonation Building","","2501","MME"],["CWP-2501-MME-MIN-002","Initialized","Pipe Rack to Module Interconnect","","2501","MME"],["CWP-2501-MME-MSE-001","Initialized","Module Setting","","2501","MME"],["CWP-2501-PPI-AGP-001","In Development","A/G Piping - Outside Building","","2501","PPI"],["CWP-2501-PPI-AGP-002","Ready For Review","A/G Piping - Jord Proxa Area","","2501","PPI"],["CWP-2501-PPI-AGP-003","In Development","A/G Pipe - FW Element Including Hydrants and Hose Stations","","2501","PPI"],["CWP-2501-PPI-AGP-004","In Development","A/G pipe - Insulation","","2501","PPI"],["CWP-2501-PPI-MCO-001","In Development","Module carryover work inside building (Pipe)","","2501","PPI"],["CWP-2501-PPI-UGP-001","In Development","Under Ground Piping","","2501","PPI"],["CWP-2501-SSS-MCO-001","Initialized","Module carryover work - Removal of Transport Supports, Sea Fastening, Grillage and Temp Pipe Supports","","2501","SSS"],["CWP-2501-SSS-MSE-001","Initialized","Misc Steel","","2501","SSS"],["CWP-2501-SSS-STR-001","Initialized","Steel Structure - Includes Equipment Ladders and Platforms","","2501","SSS"],["CWP-2501-SSS-STR-002","Initialized","Steel Structure - Jord Proxa Area","","2501","SSS"],["CWP-2502-EEE-MCO-001","Initialized","Module carryover work inside building (Electrical and Instrumentation)","","2502","EEE"],["CWP-2502-MME-EQU-001","Initialized","Equipment - Modules","","2502","MME"],["CWP-2502-MME-EQU-002","Initialized","Equipment - Carbonation Building","","2502","MME"],["CWP-2502-MME-MIN-002","Initialized","Pipe Rack to Module Interconnect","","2502","MME"],["CWP-2502-MME-MSE-001","Initialized","Module Setting","","2502","MME"],["CWP-2502-PPI-AGP-001","Initialized","A/G Piping - Outside Building","","2502","PPI"],["CWP-2502-PPI-AGP-002","Initialized","A/G Piping - Jord Proxa Area","","2502","PPI"],["CWP-2502-PPI-AGP-003","Initialized","A/G Pipe - FW Element Including Hydrants and Hose Stations","","2502","PPI"],["CWP-2502-PPI-AGP-004","Initialized","A/G pipe - Insulation","","2502","PPI"],["CWP-2502-PPI-MCO-001","Initialized","Module carryover work inside building (Pipe)","","2502","PPI"],["CWP-2502-PPI-UGP-001","Initialized","Under Ground Piping","","2502","PPI"],["CWP-2502-SSS-MCO-001","Initialized","Module carryover work - Removal of Transport Supports, Sea Fastening, Grillage and Temp Pipe Supports","","2502","SSS"],["CWP-2502-SSS-MSE-001","Initialized","Misc Steel","","2502","SSS"],["CWP-2502-SSS-STR-001","Initialized","Steel Structure - Includes Equipment Ladders and Platforms","","2502","SSS"],["CWP-2502-SSS-STR-002","Initialized","Steel Structure - Jord Proxa Area","","2502","SSS"],["CWP-2101-PPI-MCO-001","Issued","Module carryover work inside building (Pipe) - Eurodia","0","2101","PPI"],["CWP-2102-PPI-MCO-001","Initialized","Module carryover work inside building (Pipe) - Eurodia","","2102","PPI"],["CWP-2201-PPI-MCO-001","Issued","Module carryover work inside building (Pipe) - Shelton","0","2201","PPI"],["CWP-2202-PPI-MCO-001","Initialized","Module carryover work inside building (Pipe) - Shelton","","2202","PPI"],["CWP-2301-PPI-MCO-001","In Development","Module carryover work inside building (Pipe) - JORDPROXA","","2301","PPI"],["CWP-2302-PPI-MCO-001","Initialized","Module carryover work inside building (Pipe) - JORDPROXA","","2302","PPI"],["CWP-2102-MME-MSE-002","Initialized","Eurodia Platforms Pre-Assembly and Installation","","2102","MME"],["CWP-2101-MME-MCO-001","Issued","Module Carryover Work - Mechanical","0","2101","MME"],["CWP-2101-MME-MSE-002","Issued","Eurodia Platforms Pre-Assembly and Installation","0","2101","MME"],["CWP-2202-SSS-STR-003","Initialized","Steel Structure - Pipe Rack Module Setting","","2202","SSS"],["CWP-2602-PPI-MCO-001","Initialized","Module carryover work inside building (Pipe) - JORDPROXA","","2602","PPI"],["CWP-2102-MME-MCO-001","Initialized","Module Carryover Work - Mechanical","","2102","MME"],["CWP-2101-SSS-STR-004","Ready For Review","Pipe Rack Steel Legs Installation","","2101","SSS"],["CWP-2102-SSS-STR-004","Initialized","Pipe Rack Steel Legs Installation","","2102","SSS"],["CWP-4250-SSS-STR-002","Ready For Review","Pipe Rack Steel Legs Installation","","4250","SSS"],["CWP-4251-SSS-STR-002","Ready For Review","Pipe Rack Steel Legs Installation","","4251","SSS"],["CWP-4252-SSS-STR-002","Ready For Review","Pipe Rack Steel Legs Installation","","4252","SSS"],["CWP-4254-SSS-STR-002","Ready For Review","Pipe Rack Steel Legs Installation","","4254","SSS"],["CWP-4255-SSS-STR-002","Ready For Review","Pipe Rack Steel Legs Installation","","4255","SSS"],["CWP-4256-SSS-STR-002","Ready For Review","Pipe Rack Steel Legs Installation","","4256","SSS"],["CWP-4257-SSS-STR-002","Ready For Review","Pipe Rack Steel Legs Installation","","4257","SSS"],["CWP-4258-SSS-STR-002","Ready For Review","Pipe Rack Steel Legs Installation","","4258","SSS"],["CWP-4301-SSS-STR-002","Ready For Review","Pipe Rack Steel Legs Installation","","4301","SSS"],["CWP-2301-MME-MIN-001","Initialized","Module interconnection inside building - Piping","","2301","MME"],["CWP-2302-MME-MIN-001","Initialized","Module interconnection inside building - Piping","","2302","MME"],["CWP-2502-MME-MIN-001","Initialized","Module interconnection inside building - Piping","","2502","MME"],["CWP-2601-MME-MIN-001","Initialized","Module interconnection inside building - Piping","","2601","MME"],["CWP-2602-MME-MIN-001","Initialized","Module interconnection inside building - Piping","","2602","MME"]];
const o3Ids=new Set(o3Master.map(r=>r[0]));
function o3Code(x){return String(x||'').trim().toUpperCase()}
function o3Index(steps){
 const index=new Map(),byTag=new Map(),shared=new Set();
 let multi=0,other=0,blank=0;
 for(const r of steps){
  const code=o3Code(r[3]),tag=keyOf(r[12]);
  if(!o3Ids.has(code)){
   if(!code)blank++;
   else if((code.match(/CWP-/g)||[]).length>1)multi++;
   else other++;
   if(tag)shared.add(tag);
   continue;
  }
  if(!index.has(code))index.set(code,{total:0,started:0,done:0,tasks:0,closed:0});
  const rec=index.get(code);rec.total++;
  if(r[8]>0&&r[7]>0&&r[7]<=r[8]+1e-8){rec.started++;if(r[7]>=r[8]-1e-8)rec.done++}
  if(tag){if(byTag.has(tag)&&byTag.get(tag)!==code)shared.add(tag);byTag.set(tag,code)}
 }
 for(const tag of shared)byTag.delete(tag);
 return {index,byTag,multi,other,blank}
}
function lineGroups(sheets){
 const groups=new Map();
 for(const [name,i,j,m] of [['DETALLE BOP+OSBL',4,11,12],['DETALLE SHELTON',3,14,15]]){
  const [headers,...rows]=sheets[name]||[];
  if(!headers||!/^owner/i.test(headers[i])||!/^pulgadas/i.test(headers[j])||!rows.length)throw Error('Revisá las columnas de '+name);
  for(const r of rows){
   if(!r.some(x=>x!=null&&x!==''))continue;
   if(!Number.isFinite(r[j])||!r[0])throw Error('Revisá área y pulgadas en '+name+'. Guardá el Excel con las fórmulas calculadas.');
   const line=String(r[i]??'').trim(),ref=i===4?r[2]:r[1];
   const k=[r[0],line,ref,r[m]],id=JSON.stringify(k);
   if(!groups.has(id))groups.set(id,[...k,0]);
   groups.get(id)[4]+=r[j];
  }
 }
 return [...groups.values()]
}
let sharedRC=null,plannedLines=[];
async function getLines(){
 const {data,error}=await sb().from('fc_piping_estimates').select('area,material,line_detail').eq('project_id',pid).order('area');
 if(error)throw error;
 return data.flatMap(x=>(x.line_detail||[]).map(([l,r,n])=>[x.area,l,r,x.material,n]))
}
async function latestCut(){
 const {data,error}=await sb().from('fc_cm6003_cuts').select('rc').not('rc','is',null).order('id',{ascending:false}).limit(1);
 if(error)throw error;
 return data[0]?.rc||null
}
function tasksFromSheet(a){
 const h=a[0],col=k=>h.indexOf(k),tasks=Object.create(null);
 for(const k of ['Task ID','Asset - Tag','Task State','Contract ID'])if(col(k)<0)throw Error('Falta '+k);
 for(const r of a.slice(1)){
  if(String(r[col('Contract ID')]).trim()!=='CM6003')continue;
  const v=k=>String(r[col(k)]??'').trim(),id=v('Task ID'),tag=v('Asset - Tag'),status=v('Task State');
  if(!id||!tag||tasks[id]||!['Created','Started','Submitted','Completed','Closed','Rejected'].includes(status)||!['','false','no','0'].includes(v('Was Task Cancelled?').toLowerCase()))throw Error('Revisá duplicados, estado o cancelación en Smart · '+id);
  const date=r[col('Closing Date')];
  tasks[id]=[tag,status,typeof date==='number'?new Date((date-25569)*86400000).toISOString().slice(0,10):v('Closing Date')||null,v('Closed By')||null]
 }
 if(!Object.keys(tasks).length)throw Error('Sin tareas de CM6003');
 return tasks
}
async function updateFiles(files,seq){
 if(!admin()||!smartQuality()||seq!==generation)return;
 guard();
 if(!window.XLSX||!files.length||files.length>2)throw Error('Elegí el parte RC, Smart o ambos Excel.');
 const {data,error}=await sb().from('fc_cm6003_cuts').select('id').order('id',{ascending:false}).limit(1);
 if(error)throw error;
 let rc=null,tasks=null;
 for(const file of files){
  const bytes=await file.arrayBuffer(),opts={type:'array'},names=XLSX.read(bytes,{...opts,bookSheets:true}).SheetNames;
  const part=names.includes('AVANCE RC'),name=part?'AVANCE RC':names.find(n=>/exported from sc/i.test(n))||names[0];
  const sheet=XLSX.read(bytes,{...opts,dense:true,sheets:[name],cellText:false}).Sheets[name];
  const a=XLSX.utils.sheet_to_json(sheet,{header:1,blankrows:true,defval:null});
  if(part&&!rc){rc=parseRC(a);rc.name=file.name}
  else if(!part&&!tasks)tasks=tasksFromSheet(a);
  else throw Error('Elegí un solo archivo de cada tipo.')
 }
 if(seq!==generation)return;
 guard();
 const msg=[];
 if(rc)msg.push('Parte '+rc.date+' · '+rc.list.length+' pasos'+(sharedRC&&rc.date<sharedRC.date?' · ATENCIÓN, anterior al vigente':''));
 if(tasks){
  const sc=rows.filter(r=>r.sc),matches=sc.filter(r=>tasks[r.data['Task ID']]?.[0]===r.data.TAG);
  if(matches.length!==sc.length||matches.length!==Object.keys(tasks).length)throw Error('El maestro de Smart cambió. Revisá los Task ID y TAG de CM6003 antes de actualizar.');
  const changes=sc.filter(r=>tasks[r.data['Task ID']][1]!==r.data['Estado SC']);
  msg.push('Smart · '+sc.length+' ITR · '+changes.length+' cambios · '+changes.filter(r=>closed(r.data)).length+' reaperturas')
 }
 if(!confirm(msg.join('\n')+'\n¿Actualizar CM6003 para todos los usuarios?'))return;
 const result=await sb().rpc('fc_cm6003_refresh',{p_tasks:tasks,p_rc:rc,p_last:data[0]?.id||0});
 if(result.error)throw result.error;
 if(seq!==generation)return;
 alert('Actualización guardada.'+(tasks?' Estados modificados en Smart dentro de FLECAP · '+result.data:''));
 await open(group,view)
}
function uploadControl(){
 if(!admin()||!smartQuality()||!['Avance RC','Resumen','ITR'].includes(view))return;
 const seq=generation,label=document.createElement('label');
 label.style.cssText='display:block;padding:10px 0;cursor:pointer';
 label.innerHTML='Actualizar CM6003 · Smart y/o parte RC <input type="file" multiple accept=".xlsx,.xlsm">';
 const input=label.querySelector('input');
 input.onchange=async()=>{input.disabled=true;try{await updateFiles([...input.files],seq)}catch(e){alert(e.message)}finally{input.disabled=false;input.value=''}};
 id('fcBody').prepend(label)
}


function linePanel(host){
 const key='fc.lines.1.'+pid+'.'+user,seq=generation;
 let data=null;
 try{data=JSON.parse(localStorage.getItem(key))}catch{}
 const el=document.createElement('details');
 el.innerHTML='<summary style="cursor:pointer;padding:10px">Líneas · BOP / OSBL / SHELTON</summary><div class="fcBar"><label>Importar cómputo <input type="file" accept=".xlsx,.xlsm"></label><input type="search" placeholder="Línea, área, CWA o plano"><select aria-label="Asignación"><option>Todos</option><option>Individuales</option><option>Compartidas</option><option>Revisar</option></select></div><small>Importación manual solo para consulta local. BOP Tren 2 replica al Tren 1.</small><p></p><div class="fcScroll" style="max-height:300px;overflow:auto"></div>';
 host.prepend(el);
 const [file,search]=el.querySelectorAll('input'),filter=el.querySelector('select');
 function drawLines(){
  if(!data)return;
  const term=keyOf(search.value),names=new Set(),items=[];

  for(const [area,line,ref,mat,n] of data.groups){
   const parts=line.split('/').map(v=>v.trim());
   const kind=parts.some(v=>!/^\d{4}-/.test(v))?3:parts.length>1?2:1;
   if(filter.selectedIndex&&filter.selectedIndex!==kind||term&&!keyOf([area,line,ref,mat].join(' ')).includes(term))continue;
   if(kind!==3)parts.forEach(v=>names.add(v));

   items.push([area,line||'Sin código',ref,mat,['','Individual','Compartida','Revisar'][kind]])
  }
  el.querySelector('p').textContent=data.name+' · '+names.size+' códigos distintos';
  el.querySelector('.fcScroll').innerHTML='<table><thead><tr><th>Área</th><th>Línea</th><th>CWA / Plano</th><th>Material</th><th>Asignación</th></tr></thead><tbody>'+items.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
 }
 file.onchange=async()=>{
  const f=file.files[0];if(!f)return;
  file.disabled=true;
  try{
   const bytes=await f.arrayBuffer();if(seq!==generation)return;guard();
   if(!window.XLSX)throw Error('Lector de Excel no disponible.');
   const names=['DETALLE BOP+OSBL','DETALLE SHELTON'],book=XLSX.read(bytes,{type:'array',sheets:names,dense:true});
   const groups=lineGroups(Object.fromEntries(names.map(n=>[n,XLSX.utils.sheet_to_json(book.Sheets[n],{header:1,defval:null})])));
   if(data&&!confirm('¿Reemplazar el cómputo local de líneas?'))return;
   const next={name:f.name,groups};localStorage.setItem(key,JSON.stringify(next));data=next;search.value='';filter.selectedIndex=0;drawLines()
  }catch(e){alert(e.message)}finally{file.disabled=false;file.value=''}
 };
 const local=data;data=null;el.open=true;
 const notice=el.querySelector('p');notice.textContent='Consultando líneas de CM6003…';
 el.ontoggle=()=>{if(el.open)drawLines()};search.oninput=filter.onchange=drawLines;
 file.disabled=true;
 getLines().then(groups=>{
  if(seq!==generation)return;guard();
  if(!groups.length)throw Error('Sin líneas');
  data={name:'CM6003 · Cómputo compartido',groups};drawLines();
  if(local){const b=document.createElement('button');b.textContent='Ver copia local';b.onclick=()=>{data=local;drawLines()};el.querySelector('.fcBar').append(b)}
 }).catch(()=>{if(local){data=local;drawLines();notice.prepend('Sin conexión · Copia local · ')}else notice.textContent='No se pudo consultar el cómputo compartido.'}).finally(()=>file.disabled=false)
}
function o3Panel(host,mode,rc,change){
 const pipe=mode==='pipe',master=pipe?o3Master.filter(x=>x[5]==='PPI'):o3Master;
 const {index,byTag,multi,other,blank}=o3Index(rc?.list||[]);
 const link=d=>byTag.get(keyOf(d.TAG));
 if(!pipe)for(const r of rows)if(r.sc){
  const rec=index.get(link(r.data));if(rec){rec.tasks++;if(closed(r.data))rec.closed++}
 }
 const box=document.createElement('section');
 box.style.margin='10px 0';
 const active=[...index.values()].filter(x=>x.started);
 const count=master.filter(x=>index.has(x[0])).length;
 box.innerHTML='<div style="padding:10px;border:1px solid #42708b;border-radius:8px"><b>O3 · 12/12/2026 · '+master.length+' CWP'+(pipe?' de Piping':'')+'</b> · '+(rc?count+' con pasos de asignación única · Parte '+esc(rc.date):'Sin parte RC local')+
 (mode==='exec'&&rc?'<p>'+active.length+' CWP con avance registrado · '+active.filter(x=>x.tasks>x.closed).length+' con ITR sin cierre por TAG · '+active.filter(x=>!x.tasks).length+' sin cruce con Smart</p>':'')+
 (pipe?'<p>Referencia por paquete. Las juntas y pulgadas no tienen asignación CWP confirmada.</p>':'<p>ITR por TAG individual vinculado a un único CWP del parte. El cierre corresponde al TAG, no al paquete.</p>')+
 (rc&&!pipe?'<small>Pasos fuera del cruce · '+blank+' sin código · '+multi+' compartidos · '+other+' sin coincidencia en O3</small>':'')+
 '<details><summary style="cursor:pointer;padding:8px 0">Consultar paquetes y filtrar'+(mode==='exec'||pipe?' el listado':'')+'</summary><div class="fcBar"></div><div class="fcScroll" style="max-height:285px;overflow:auto"></div></details></div>';
 host.prepend(box);
 const bar=box.querySelector('.fcBar'),out=box.querySelector('.fcScroll');
 const fields=pipe?[[4,'CWA'],[0,'CWP']]:[[4,'CWA'],[5,'disciplina'],[0,'CWP']];
 const controls=fields.map(([i,label])=>{
  const el=document.createElement('select');el.setAttribute('aria-label',label);el.style.maxWidth='100%';bar.append(el);
  el.add(new Option('Todo · '+label,''));for(const v of [...new Set(master.map(r=>r[i]))].sort())el.add(new Option(v,v));return el
 });
 let selected=null;
 function update(){
  const match=r=>fields.every(([i],n)=>!controls[n].value||r[i]===controls[n].value);
  const list=master.filter(match);selected=controls.some(el=>el.value)?new Set(list.map(x=>x[0])):null;
  out.innerHTML='<table><thead><tr>'+['CWP','Estado O3','Rev.','Descripción','Pasos con avance / total','Completos',...(pipe?[]:['ITR cerrados / total por TAG'])].map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+list.map(([code,status,desc,rev])=>{
   const x=index.get(code);
   return '<tr>'+[code,status,rev||'—',desc,x?x.started+' / '+x.total:'—',x?x.done:'—',...(pipe?[]:[x?.tasks?x.closed+' / '+x.tasks:'—'])].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>'
  }).join('')+'</tbody></table>';
  box.querySelector('summary').textContent='Paquetes O3 · '+list.length+' de '+master.length+(selected?' · Filtro activo':'');
 }
 controls.forEach((el,n)=>el.onchange=()=>{
  if(n<controls.length-1){
   const last=controls.at(-1);last.value='';
   for(const opt of last.options)if(opt.value)opt.hidden=!master.some(r=>r[0]===opt.value&&fields.slice(0,-1).every(([i],j)=>!controls[j].value||controls[j].value===r[i]));
  }
  update();change?.()
 });
 box.querySelector('details').ontoggle=()=>{if(!out.firstChild)update()};
 return {accept:code=>!selected||selected.has(o3Code(code)),link}
}
function o3Local(){if(sharedRC)return sharedRC;try{return JSON.parse(localStorage.getItem('fc.rc.1.'+pid+'.'+user))}catch{return null}}
function parseRC(a){
 const h=a[4]||[],days=[];
 if(h[0]!=='ID'||h[11]!=='Tipo'||!String(h[18]).includes('CWP'))throw Error('Revisá los encabezados de AVANCE RC en la fila 5.');
 h.forEach((v,j)=>{if(j>=19&&v==='Cant.'&&Number.isFinite(a[2][j]))days.push(j)});
 const ids=new Set(),list=[];let last=0,item;
 for(const r of a.slice(5)){
  if(!r[0]&&!r[11])continue;
  const [id,, ,code,desc,u,,,step,name,,type,total,n,credit,check,,,cwp]=r;
  if(!id||ids.has(id)||!['ITEM','PASO'].includes(type)||!Number.isFinite(credit))throw Error('ID repetido, tipo inválido o fórmula sin calcular en '+id+'. Recalculá y guardá el Excel.');
  ids.add(id);
  if(type==='ITEM'){item=r;continue}
  if(!item||item[3]!==code||![total,n].every(Number.isFinite))throw Error('Revisá cantidades y agrupación de '+id);
  for(const j of days)if(Number.isFinite(r[j])&&r[j]!==0)last=Math.max(last,a[2][j]);
  const tag=String(desc).split('|')[0].trim();
  list.push([id,code,desc,cwp,step,name,u,n,total,credit,item[14],check,total===1&&/^\d{4}-[A-Z]+-\d+[A-Z]?$/i.test(tag)?tag:'']);
 }
 if(!list.length)throw Error('Sin pasos de construcción.');
 return {list,date:last?new Date((last-25569)*86400000).toISOString().slice(0,10):'Sin fecha diaria',items:ids.size-list.length}
}
function rcView(){
 const key='fc.rc.1.'+pid+'.'+user,body=id('fcBody'),seq=generation;
 let data=o3Local(),offset=0,selection=[];
 body.innerHTML='<div class="fcBar"><button>Exportar selección</button></div><p>'+(sharedRC?'Parte compartido de CM6003':data?'Parte local de este navegador':'Sin parte compartido')+'</p><div id="rcInfo"></div><div class="fcBar"><input data-fc="query" placeholder="CWP, ítem, TAG o paso" type="search"><select data-fc="query"><option>Con avance</option><option>Todos los pasos</option><option>Sin avance</option><option>Falta identificar TAG</option><option>ITR abiertos del TAG</option><option>Revisar cantidades</option></select></div><div id="rcTable"></div>';
 const search=body.querySelector('input'),filter=body.querySelector('select');
 const pct=x=>(100*x).toLocaleString('es-AR',{maximumFractionDigits:2})+' %';
 let packages=o3Panel(body,'rc',data,()=>{offset=0;draw()});
 const rcSearch=new WeakMap(),rcStats=new Map();
 const cols=['ID','CWP','Ítem','Descripción','Paso','Ejecutado','Total','Unidad','Físico','Aporte RC','RC ítem','Construcción','TAG individual','ITR cerrados / total del TAG','Calidad del TAG','Control'];
 function draw(){
  if(!data){id('rcInfo').textContent='Falta cargar el parte con AVANCE RC.';return}
  const term=keyOf(search.value),f=filter.selectedIndex;
  selection=[];
  for(const r of data.list){
   const [code,item,desc,cwp,step,name,u,n,total,credit,acc,check,tag]=r;
   if(!packages.accept(cwp))continue;
   if(term){
    if(!rcSearch.has(r))rcSearch.set(r,keyOf(r.join(' ')));
    if(!rcSearch.get(r).includes(term))continue;
   }
   const k=keyOf(tag);
   if(!rcStats.has(k)){
    const tasks=tag?taskIndex.get(k)||[]:[],done=tasks.filter(closed).length;
    rcStats.set(k,{tasks,done,unknown:tasks.some(t=>!keyOf(t['Estado SC']))});
   }
   const {tasks,done,unknown}=rcStats.get(k);
   const invalid=total<=0||n<0||n>total+1e-8;
   const quality=!tag?'Sin cruce':!tasks.length?'Sin ITR asociado':unknown?'Revisar estado SC':done===tasks.length?'Finalizada':'ITR abiertos';
   if(![n>0,true,n===0,!tag&&n>0,quality==='ITR abiertos'&&n>0,invalid||check][f])continue;
   selection.push([code,cwp,item,desc,step+' · '+name,n,total,u,total>0?pct(n/total):'—',pct(credit),pct(acc),invalid?'Revisar':n===0?'Pendiente':n>=total-1e-8?'Completa':'En ejecución',tag||'—',tasks.length?done+' / '+tasks.length:'—',quality,invalid?'Revisar cantidad':check||(!tag?'Falta identificar TAG':n>0&&quality==='ITR abiertos'?'Revisar ITR aplicables':'')]);
  }
  id('rcInfo').innerHTML='<strong>'+esc(data.name)+' · Última carga diaria '+esc(data.date)+'</strong><p>'+data.items+' ítems · '+data.list.length+' pasos · '+data.list.filter(r=>r[7]>0).length+' con avance. El físico corresponde a cada paso. El RC del ítem se repite y no se suma. Los ITR corresponden al TAG completo, sin asignación automática al paso. Las fechas históricas pueden ser provisorias.</p>';
  const out=id('rcTable');
  out.innerHTML='<p>'+selection.length+' pasos · Página '+(offset/50+1)+' <button '+(!offset?'disabled':'')+'>Anterior</button> <button '+(offset+50>=selection.length?'disabled':'')+'>Siguiente</button></p><div class="fcScroll" style="overflow:auto;max-height:50vh"><table><thead><tr>'+cols.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+selection.slice(offset,offset+50).map(r=>'<tr>'+r.map((v,i)=>'<td style="'+([3,4].includes(i)?'white-space:normal;min-width:200px;':'')+(i===15&&v?'color:#a74a10;font-weight:600':'')+'">'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  out.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{offset+=i?50:-50;draw()})
 }
 search.oninput=filter.onchange=()=>{offset=0;draw()};
 body.querySelector('button').onclick=()=>{
  if(!selection.length||!window.XLSX)return;
  const book=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([cols,...selection]),'Construcción y Calidad');
  XLSX.writeFile(book,'CM6003_RC_'+data.date+'.xlsx')
 };
 draw()
}

function executiveRC(punch){
 let rc;
 rc=o3Local();
 const steps=Array.isArray(rc?.list)?rc.list:null;
 const valid=(steps||[]).filter(r=>r[8]>0&&r[7]>=0&&r[7]<=r[8]+1e-8);
 const complete=valid.filter(r=>r[7]>0&&r[7]>=r[8]-1e-8);
 const tasks=rows.filter(r=>r.sc).map(r=>r.data),done=tasks.filter(closed).length;
 const missing=tasks.filter(d=>!keyOf(d['Estado SC'])).length;
 const open=punch.filter(p=>p.data.Estado==='Abierto');
 const tags=new Map(),priority=[];
 let unidentified=0,unlinked=0;
 for(const r of complete){
  const k=keyOf(r[12]);
  if(!k){unidentified++;continue}
  if(!tags.has(k))tags.set(k,{tag:r[12],count:0});
  tags.get(k).count++;
 }
 for(const [k,x] of tags){
  const all=taskIndex.get(k)||[];
  if(!all.length){unlinked++;continue}
  const pending=all.filter(d=>!closed(d));
  if(pending.length)priority.push({...x,n:pending.length,disc:[...new Set(pending.map(d=>d.Disciplina||'Sin disciplina'))].join(', ')})
 }
 priority.sort((a,b)=>b.n-a.n||String(a.tag).localeCompare(String(b.tag)));
 const card=(label,value)=>'<div><strong>'+esc(value)+'</strong>'+label+'</div>';
 const pct=(n,t)=>t?(100*n/t).toLocaleString('es-AR',{maximumFractionDigits:1})+' %':'Sin datos';
 const classes=['A','B','C'].map(c=>c+' '+open.filter(p=>keyOf(p.data.Clase)===c.toLowerCase()).length);
 const other=open.filter(p=>!['a','b','c'].includes(keyOf(p.data.Clase))).length;
 id('fcBody').innerHTML=`<style>
 #fcExecutive{max-width:1120px;margin:auto;line-height:1.45}
 @media screen{#fcPanel #fcExecutive{color:#e3eff9;background:#081e30}#fcPanel #fcExecutive .fcGrid>div{background:#10344b!important;color:#dceef9!important;border:1px solid #28536a}#fcPanel #fcExecutive strong{color:#62dfcd!important}}
 @media print{#fcPanel:has(#fcExecutive),#fcPanel #fcExecutive *{color:black!important;background:white!important;box-shadow:none!important}#fcExecutive .fcGrid{display:grid;grid-template-columns:repeat(2,1fr)}#fcExecutive tr{break-inside:avoid}#fcExecutive{font-size:10pt}}
 </style><section id="fcExecutive"><div class="fcBar">${button('Actualizar','reload')+button('Imprimir / PDF','execPDF')+button('Informe detallado','execDetail')}</div>
 <p>Consulta del ${new Date().toLocaleDateString('es-AR')} · ${steps?(sharedRC?'Parte compartido ':'Parte local ')+esc(rc.name)+' · Última carga diaria '+esc(rc.date):'Sin parte RC en este navegador'}</p>
 <div class="fcGrid">${card('ITR cerrados en Smart',pct(done,tasks.length))+card('Cerrados / total de ITR',tasks.length?done+' / '+tasks.length:'Sin datos')+card('Pasos RC completos / válidos',steps?complete.length+' / '+valid.length:'—')+card('Punch abiertos',open.length)}</div>
 <p>Punch abiertos por categoría · ${classes.join(' · ')}${other?' · Otros '+other:''}</p>
 <h3>Construcción y Calidad</h3>
 ${!steps?'Importá el parte para cruzar los pasos con Smart Completions.':`<p>${priority.length} TAG con al menos un paso completo e ITR sin cierre. Se consideran todos los ITR del TAG. Verificá cuáles corresponden al paso ejecutado.</p>
 ${priority.length?'<div class="fcScroll"><table><thead><tr><th>TAG</th><th>Pasos completos</th><th>ITR sin cierre</th><th>Disciplina</th></tr></thead><tbody>'+priority.slice(0,5).map(x=>'<tr><td>'+esc(x.tag)+'</td><td>'+x.count+'</td><td>'+x.n+'</td><td>'+esc(x.disc)+'</td></tr>').join('')+'</tbody></table></div>':''}
 <p>${priority.length>5?'Se muestran los 5 TAG con más ITR sin cierre. ':''}Pasos completos sin TAG individual · ${unidentified} &nbsp; TAG con pasos completos sin ITR asociado · ${unlinked} &nbsp; Pasos excluidos por cantidades inválidas · ${steps.length-valid.length}</p>`}
 <p>${tasks.length?'ITR sin cierre · '+(tasks.length-done)+' (incluye '+missing+' sin estado).':'Sin ITR de Smart para evaluar el cierre.'} El conteo de pasos no representa avance físico ponderado.</p>
 <div class="fcBar">${button('Avance RC','rcDirect')+button('Ver ITR','execITR')}</div></section>`;
 o3Panel(id('fcExecutive'),'exec',rc);
}
let itrPackages=null;
function render(){
 itrPackages=null;
 if(view==='Avance RC'&&smartQuality()){rcView();uploadControl();return}
 let html='',list=rows;
 const punch=(state.punches||[]).map(p=>({kind:'Pendiente',data:{TAG:p.tag,Punch:p.id,Clase:p.categoria,Descripción:p.descripcion,Estado:p.estado==='CERRADO'?'Cerrado':'Abierto',Responsable:p.responsable,Vencimiento:p.fecha_objetivo}}));
 if(view==='Informe ejecutivo'&&smartQuality())return executiveRC(punch);
 if(view==='Ficha TAG')return ficha(punch);
 if(view==='Preparación de entrega'){list=readiness(punch);html='<p>Control previo del módulo activo. Se detallan registros pendientes, punch abiertos y documentos sin firma. La autorización de entrega corresponde al responsable del proyecto.</p>'}else  if(view==='Resumen'){
 let f=rows.filter(r=>r.kind==='Campo'),c=f.filter(r=>r.data.Construcción==='Completa').length,l=f.filter(r=>r.data.Calidad==='Finalizada').length;
 const tasks=rows.filter(r=>r.sc),stats=smartQuality()?{done:tasks.filter(r=>closed(r.data)).length,total:tasks.length}:progressForTags(state.tags||[]);
 const card=(k,v)=>'<div><strong>'+v+'</strong>'+k+'</div>';
 html='<div class="fcGrid">'+card(smartQuality()?'Registros cerrados en Smart':'Registros realizados o presentados',stats.done+' / '+stats.total)+(scope==='quality'?card('Construcción completa',c+' / '+f.length)+card('Calidad finalizada',l+' / '+f.length)+card('Terminadas sin liberación',f.filter(r=>r.data.Construcción==='Completa'&&r.data.Calidad!=='Finalizada').length):'')+card('Punch abiertos',punch.filter(p=>p.data.Estado==='Abierto').length)+'</div><h3>Alertas del módulo</h3>';
 if(compact&&scope==='precom')html=html.replace('<h3>Alertas del módulo</h3>',precomSummary(state.tags||[])+'<h3>Alertas de Precomisionado</h3>');
 if(compact&&smartQuality()){
  const rc=o3Local();
  const valid=rc?.list.filter(r=>r[8]>0&&r[7]>=0&&r[7]<=r[8]+1e-8)||[];
  html='<div class="fcGrid">'+card('ITR cerrados en Smart',stats.done+' / '+stats.total)+card('Punch abiertos',punch.filter(p=>p.data.Estado==='Abierto').length)+(rc?card('Pasos RC con avance',rc.list.filter(r=>r[7]>0).length+' / '+rc.list.length)+card('Pasos RC completos',valid.filter(r=>r[7]>=r[8]-1e-8).length):'')+'</div><p>'+(rc?(sharedRC?'Parte compartido · ':'Parte local · ')+esc(rc.name)+' · Última carga diaria '+esc(rc.date):'Sin parte de Construcción en este navegador.')+' '+button(rc?'Ver avance RC':'Importar avance RC','rcDirect')+'</p><h3>Alertas de seguimiento y campo</h3>';
 }
 list=rows.concat(punch).filter(r=>alertOf(r.data))
 }else if(view==='Buscar'){
 list=rows.concat(punch,(state.tags||[]).map(t=>({kind:'Matriz',data:{TAG:t.tag,Descripción:t.descripcion,Sistema:t.sistema,Subsistema:t.subsistema}})));
 if(scope==='quality')list=list.concat(plannedLines.map(([area,line,ref,mat,n])=>({kind:'Línea prevista',data:{Línea:line,Descripción:[area,ref,mat].filter(Boolean).join(' · '),Estado:line.includes('/')?'Compartida':/^\d{4}-/.test(line)?'Prevista':'Revisar'}})),spoolRows.map(r=>({kind:'Spool',data:{Línea:r.line_number,ISO:r.isometric_number,Spool:r.spool_number,Estado:r.status}})),window.fcCombine(window.__FLECAP_TRACE_ROWS__||[],window.fcLive).map(t=>({kind:'Junta',data:{Línea:t.__line,ISO:t.__iso,Spool:t.__spool,Junta:t.__joint,Estado:t.__status}})),(state.flecapPipingQuality||[]).map?.(t=>({kind:'Línea',data:{Línea:t.line,Spool:t.spool}}))||[])
 }else if(schemas[view])list=rows.filter(r=>r.kind===view);
 else if(group==='Informes'){
 let start=view==='Parte diario'?day():view==='Últimos 7 días'?day(-6):null;
 list=rows.filter(r=>!r.sc||view!=='Dossier').filter(r=>!start||new Date(r.updated_at)>=new Date(start+'T00:00:00'));
 html='<p>'+esc(start?start+' al '+day()+' · Última modificación por registro':'Corte al '+day()+' · Filtrá por sistema o TAG')+'</p>';
 }
 if(compact&&view==='Punch'&&selectedPunch){
  list=list.filter(r=>String(r.data.Punch)===String(selectedPunch.id));
  html='<p>'+esc(selectedPunch.tag)+' · '+esc(selectedPunch.descripcion)+' '+button('Todas las evidencias','allProof')+'</p>'
 }
 if(compact&&view==='Parte diario'){
  html='<div class="fcBar"><label>Desde <input type="date" data-fc="date" id="rcFrom" value="'+dateFrom+'"></label><label>Hasta <input type="date" data-fc="date" id="rcTo" value="'+dateTo+'"></label>'+button('Hoy','todayRC')+button('7 días','weekRC')+'</div><small>Por última modificación del registro</small>';
  list=rows.filter(r=>{const d=new Date(r.updated_at);if(!Number.isFinite(+d))return false;const key=new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10);return (!dateFrom||key>=dateFrom)&&(!dateTo||key<=dateTo)})
 }
 filtered=list;
 id('fcBody').innerHTML=html+'<div class="fcBar"><input type="search" id="fcFind" placeholder="TAG, línea, documento, responsable…" aria-label="Buscar" value="'+esc(filters[pid+scope+view])+'">'+(schemas[view]&&!(smartQuality()&&view==='ITR')&&access[scope]==='edit'?button('Nuevo','new'):'')+button('Actualizar','reload')+button('Excel','xls')+button('Imprimir / PDF','print')+'</div><div id="fcResults"></div>';
 if(compact&&view==='Parte diario'){
  const update=()=>{dateFrom=id('rcFrom').value;dateTo=id('rcTo').value;page=0;render()};
  id('rcFrom').onchange=id('rcTo').onchange=update
 }
 if(compact&&view==='Buscar')id('fcFind').before(Object.assign(document.createElement('button'),{textContent:'Ver ficha TAG / QR',type:'button',onclick:()=>open('Inicio','Ficha TAG')}));
 if(smartQuality()&&view==='ITR')itrPackages=o3Panel(id('fcBody'),'itr',o3Local(),()=>{page=0;draw()});
 uploadControl();
 id('fcFind').oninput=()=>{page=0;filters[pid+scope+view]=id('fcFind').value;draw()};draw()
}
let selection=[];
const searchText=new WeakMap();
function matchesRow(r,term,today){
 let item=searchText.get(r);
 if(!item||item.day!==today){
  item={day:today,value:norm(Object.values(flatten(r)).join(' '))};
  searchText.set(r,item);
 }
 return item.value.includes(term);
}
const norm=v=>String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function flatten(r){
 let d={...r.data};
 if(view==='ITR'&&itrPackages&&r.sc)d['CWP por TAG']=itrPackages.link(d)||'Sin cruce único';
 if(r.kind==='Documentos'&&d.Envío)d.Días=Math.round((Date.parse(d.Respuesta||day())-Date.parse(d.Envío))/86400000);
 return {TipoRegistro:r.kind,...d,Alerta:alertOf(d),Actualización:r.updated_at?new Date(r.updated_at).toLocaleString('es-AR'):''}
}
function draw(print=false){
 const term=norm(id('fcFind').value.trim());
 const today=day();
 selection=term?filtered.filter(r=>matchesRow(r,term,today)):filtered;
 if(view==='ITR'&&itrPackages)selection=selection.filter(r=>itrPackages.accept(itrPackages.link(r.data)));
 let keys=schemas[view]?Object.keys(flatten({kind:view,data:{...schemas[view],Envío:view==='Documentos'?day():undefined}})).filter(k=>k!=='Envío'||view==='Documentos'):['Registro','Referencia','Detalle','Estado','Responsable','Alerta','Actualización'];
 const start=print?0:page*60;
 if(view==='Campo'&&smartQuality())keys.splice(keys.indexOf('ITR')+1,0,'Base');
 if(view==='ITR'&&filtered.some(r=>r.sc))keys=[...(itrPackages?['CWP por TAG']:[]),'TAG','Registro','Estado SC','Task ID','Disciplina','Modelo','Cierre','Cerrado por','Resultado','Fecha','Responsable','Observaciones'];
 if(view==='Preparación de entrega')keys=['Sistema','Subsistema','Registros','Estado','Detalle'];
 id('fcResults').innerHTML='<p>'+selection.length+' registros '+(page?button('Anterior','prev'):'')+(start+60<selection.length?button('Siguiente','next'):'')+'</p><div class="fcScroll"><table><thead><tr><th></th>'+keys.map(k=>'<th>'+esc(k)+'</th>').join('')+'</tr></thead><tbody>'+selection.slice(start,print?undefined:start+60).map((r,i)=>{
 const d=flatten(r),vs=schemas[view]||view==='Preparación de entrega'?keys.map(k=>d[k]):[r.kind,d.TAG||d.Código||d.Línea||d.Subsistema,d.Actividad||d.Título||d.Descripción||d.Intervención||d.Acción||d.Registro||d.Número||[d.ISO,d.Spool,d.Junta].filter(Boolean).join(' / '),d.Estado||d.Resultado||[d.Construcción,d.Calidad,d.Smart].filter(Boolean).join(' / '),d.Responsable,d.Alerta,d.Actualización];
 return '<tr><td>'+(d.TAG?button('Ficha','tag'+(i+start)):'')+(r.id?button('Ver','row'+(i+start)):'')+'</td>'+vs.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>'
 }).join('')+'</tbody></table></div>'
}

async function edit(r,createKind){
 if(r?.sc){
 id('fcBody').innerHTML='<h3>Smart Completions · Solo lectura</h3><dl>'+Object.entries(r.data).map(([k,v])=>'<dt><b>'+esc(k)+'</b></dt><dd>'+esc(v)+'</dd>').join('')+'</dl>'+button('Volver','tab'+view);
 return
 }
 let kind=r?.kind||createKind||view,d=r?.original||r?.data||(createKind?{TAG:focusTag}:{}),write=access[scope]==='edit',seq=generation;
 if(compact&&!r&&kind==='Punch'&&view==='Punch'&&selectedPunch)d={TAG:selectedPunch.tag,Punch:selectedPunch.id};
 let img='';
 if(r){
 const a=await sb().from('fc_obra').select('photo').eq('id',r.id).eq('version',r.version).single();if(seq!==generation)return;
 if(a.error)throw Error('El registro cambió. Actualizá el listado.');img=a.data.photo||''
 }
 const fields=Object.entries(schemas[kind]).map(([k,v])=>{
 let value=d[k]||'',attrs=' name="'+esc(k)+'" '+(v===1?'required':'');
 let el=kind==='Punch'&&k==='Punch'?'<select required name="Punch"><option value="">Seleccionar</option>'+(state.punches||[]).map(p=>'<option value="'+esc(p.id)+'" '+(String(value)===String(p.id)?'selected':'')+'>'+esc(p.tag+' · '+p.descripcion)+'</option>').join('')+'</select>':typeof v==='string'&&v.includes('|')?'<select'+attrs+'>'+v.split('|').map(o=>'<option '+(o===value?'selected':'')+'>'+o+'</option>').join('')+'</select>':
 ['Observaciones','Comentarios','Acción'].includes(k)?'<textarea maxlength="3000"'+attrs+'>'+esc(value)+'</textarea>':'<input maxlength="350" '+(k==='TAG'?'list="fcTags"':'')+' type="'+(typeof v==='string'?v:'text')+'"'+attrs+' value="'+esc(value)+'">';
 return '<label>'+esc(k)+el+'</label>'
 }).join('');
 id('fcBody').innerHTML='<h3>'+esc(titles[kind]||kind)+(r?' · v'+r.version:'')+'</h3><form id="fcForm"><fieldset '+(write?'':'disabled')+'>'+fields+'<datalist id="fcTags">'+(state.tags||[]).map(t=>'<option value="'+esc(t.tag)+'">').join('')+'</datalist>'+(write?'<label>Foto de evidencia<input id="fcFile" type="file" accept="image/jpeg,image/png,image/webp"></label>':'')+'</fieldset><img id="fcPhoto" alt="Evidencia" '+(img?'src="'+esc(img)+'"':'hidden')+'><div class="fcBar">'+(write?'<button>Guardar</button>':'')+button('Volver','reload')+'</div></form>';
 const form=id('fcForm');form.oninput=()=>dirty=true;
 if(smartQuality()&&kind==='Campo'){for(const k of ['Calidad','Smart'])form.elements[k].closest('label').hidden=true;form.elements.ITR.placeholder='Task ID exacto o vacío para todo el TAG';form.elements.ITR.closest('label').append('Se calcula desde Smart. Sin Task ID se evalúa el TAG completo.');}
 if(kind==='Punch')form.elements.Punch.onchange=()=>{form.elements.TAG.value=(state.punches||[]).find(p=>String(p.id)===form.elements.Punch.value)?.tag||''};
 form.onsubmit=async e=>{
 e.preventDefault();if(!write||busy)return;
 busy=true;
 try{
 guard();const data=Object.fromEntries(new FormData(form));for(let k in data)data[k]=data[k].trim();
 if(Object.entries(schemas[kind]).some(([k,v])=>v===1&&!data[k]))throw Error('Completá los campos obligatorios.');
 if(kind==='Punch'&&!(state.punches||[]).some(p=>String(p.id)===data.Punch&&p.tag===data.TAG))throw Error('Verificá el ID del Punch y su TAG.');
 if(data.Respuesta&&(!data.Envío||data.Respuesta<data.Envío))throw Error('Revisá las fechas de envío y respuesta.');
 const payload={data};let file=id('fcFile').files[0];
 if(file){
 let bitmap=await createImageBitmap(file),canvas=document.createElement('canvas'),ratio=Math.min(1,1400/Math.max(bitmap.width,bitmap.height));
 canvas.width=bitmap.width*ratio;canvas.height=bitmap.height*ratio;canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 payload.photo=canvas.toDataURL('image/jpeg',0.76);if(payload.photo.length>=1500000)throw Error('La foto supera el límite. Elegí otra de menor resolución.')
 }
 guard();let table=sb().from('fc_obra');
 const result=await (r?table.update(payload).eq('id',r.id).eq('version',r.version):table.insert({...payload,kind,module:scope,project_id:pid})).select('id').maybeSingle();
 if(result.error)throw result.error;if(!result.data)throw Error('Registro modificado desde otra sesión. Revisá los cambios antes de continuar.');
 dirty=false;busy=false;await open(group,view)
 }catch(e){error(e);id('fcStatus').scrollIntoView()}finally{busy=false}
 }
}
dlg.onclick=async e=>{
 const a=e.target.dataset.fc;if(!a||busy)return;
 try{
 if(a==='tabITR'&&compact)filters[pid+scope+'ITR']='';
 if(a==='execPDF')return window.print();
 if(a==='execITR'){filters[pid+scope+'ITR']='';return await open('Calidad','ITR')}
 if(a==='execDetail'){const b=q('#nav [data-page="reportes"]');if(!b||b.disabled)throw Error('Informe detallado no disponible');if(close())b.click();return}
 if(a==='rcDirect'&&smartQuality())return await open('Calidad','Avance RC');
 if(a==='qr')return await scan();
 if(a.startsWith('tag')){focusTag=selection[Number(a.slice(3))].data.TAG;return await open('Inicio','Ficha TAG')}
 if(a==='evidence'||a==='activity')return await edit(null,a==='activity'?'Campo':'Punch');
 if(a==='close')return close();
 if(a.startsWith('tab'))return await open(group,a.slice(3));
 if(a==='todayRC'||a==='weekRC'){dateFrom=day(a==='todayRC'?0:-6);dateTo=day();page=0;return render()}
 if(a==='reload')return await open(group,view);
 if(a==='allProof'){selectedPunch=null;page=0;return render()}
 if(a==='new'||a.startsWith('row'))return await edit(a==='new'?null:selection[Number(a.slice(3))]);
 if(a==='prev'||a==='next'){page+=a==='next'?1:-1;draw()}
 if(a==='xls'){
 if(!window.XLSX)throw Error('Excel no disponible. Verificá la conexión.');
 const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(selection.map(flatten)),'Seguimiento');XLSX.writeFile(wb,pid+'_'+scope+'_'+view+'_'+day()+'.xlsx')
 }
 if(a==='print'){
 draw(true);
 try{
 if(view==='Dossier'){
 const block=document.createElement('section');block.id='fcDossier';id('fcResults').append(block);
 const ids=selection.map(r=>r.id);
 for(let i=0;i<ids.length;i+=10){
 guard();const res=await sb().from('fc_obra').select('id,photo,version').eq('project_id',pid).eq('module',scope).in('id',ids.slice(i,i+10));if(res.error)throw res.error;
 for(const row of selection.slice(i,i+10)){
 const match=res.data.find(x=>x.id===row.id&&x.version===row.version);
 if(!match)throw Error('Cambió un registro. Actualizá antes de imprimir.');
 const card=document.createElement('article');card.innerHTML='<h3>'+esc(row.kind)+' · '+esc(row.data.TAG||row.data.Código||row.data.Subsistema)+'</h3>'+Object.entries(flatten(row)).filter(([k,v])=>v!==''&&v!=null).map(([k,v])=>'<div><b>'+esc(k)+'</b> '+esc(v)+'</div>').join('');
 if(match.photo){let img=new Image();img.src=match.photo;await img.decode();card.append(img)}
 block.append(card)
 }
 }
 }
 window.print()
 }finally{if(id('fcResults'))draw()}
 }
 if(a==='backup'&&admin()){
 const data=await readAll('fc_history',true);guard();
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));link.download=pid+'_'+scope+'_historial_'+day()+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000)
 }
 }catch(e){error(e)}
};
let pipingError='',liveOwner='',spoolRows=[];
async function piping(){
 if(pid!=='rio-tinto-cm6003'||mod()!=='quality'||access.quality==='none')return;
 const owner=user;
 try{
 const [joints,spools]=await Promise.all(['welding_joints','piping_spools'].map(t=>window.fcReadPiping(sb(),pid,t)));
 if(owner!==window.PECOM_CURRENT_EMAIL||pid!==localStorage.getItem('flecap_active_project_v1'))return;
 window.fcSpools=spoolRows=spools;
 const sent=new Set(spools.filter(s=>s.sent_to_site).map(s=>s.id));
 window.fcLive=joints.map(j=>({__line:j.line_number,__iso:j.isometric_number,__spool:j.spool_number,__joint:j.joint_number,__type:j.joint_type,__dia:j.diameter,__date:['SOLDADA','EN_INSPECCION','LIBERADA'].includes(j.status)?j.welded_on:null,__status:j.status,__dispatched:sent.has(j.spool_id)?'SI':''}));
 pipingError='';document.dispatchEvent(new CustomEvent('flecap:weld-trace-updated'))
 }catch(e){pipingError='Falta actualizar juntas y spools. Verificá la conexión.'}
}
addEventListener('message',e=>{if(e.origin===location.origin&&e.data==='fc-piping'&&e.source===q('#fcBody iframe')?.contentWindow)piping()});
function setupTracking(){
 if(id('fcTrackingStyle')||mod()!=='quality')return;
 const style=document.createElement('style');style.id='fcTrackingStyle';
 style.textContent=`
 #flecapTraceability #ftrActivity .ftr-s-kpis>div:nth-child(3),label:has(>input#fwpTotal){display:none!important}
 @media(min-width:720px){#flecapTraceability #ftrActivity .ftr-s-kpis{grid-template-columns:repeat(2,minmax(0,1fr))!important}}
 body:not([data-flecap-module="precom"]) main #pipingQuality.active ~ #flecapTraceability.page{display:block!important;margin-top:14px}
 #fcPipeExtras iframe{width:100%;height:80vh;border:0}
 #fcMenu button[data-group="Piping"]{white-space:normal}
 `;
 document.head.append(style);
 const note=q('#flecapTraceability .ftr-s-note');if(note)note.textContent='Avance acumulado de soldadura · SW';
 const kpis=id('ftrKpis');
 if(kpis){
  const clean=()=>{for(const el of kpis.querySelectorAll('small'))if(/previstas/i.test(el.textContent))el.remove()};
  clean();new MutationObserver(clean).observe(kpis,{childList:true})
 }
 const title=q('#flecapTraceability .ftr-head h2');if(title)title.textContent='Trazabilidad de soldadura';
}
function openTracking(){
 const trace=id('flecapTraceabilityBtn'),pipe=id('flecapPipingQualityBtn');
 if(mod()!=='quality'||!trace||!pipe||trace.disabled||pipe.disabled)throw Error('Seguimiento todavía no está disponible.');
 trace.click();pipe.click();
 const section=id('flecapTraceability');
 if(section&&!id('fcPipeExtras')){
  const extra=document.createElement('div');extra.id='fcPipeExtras';
  extra.innerHTML='<iframe loading="lazy" title="Juntas y spools" src="/soldadura-rio-tinto.html?panel=1"></iframe>';
  section.append(extra);o3Panel(extra,'pipe',o3Local());linePanel(extra)
 }
 document.body.classList.remove('flecap-mobile-menu-open');
}
function compactMenu(bar){
 setupTracking();
 const quality=mod()==='quality';
 const closeLink=['Sistemas y cierre','Sistemas y cierre','Preparación de entrega'];
 const links=[['Matriz',matrixGroup(),'Matriz'],...(quality?[['Seguimiento y trazabilidad','Piping','Seguimiento y trazabilidad']]:[]),['Punch List','Punch List','Pendientes'],...(quality?[]:[closeLink]),['Informes','Informes',quality?'Informe ejecutivo':'Informe de avance']];
 const link=([label,g,t])=>'<button type="button" data-fc="route" data-group="'+esc(g)+'" data-view="'+esc(t)+'">'+esc(label)+'</button>';
 const tools=[...(access[mod()]==='edit'?[['Actualizar desde Excel',matrixGroup(),'Excel']]:[]),...(quality?[['Documentos','Calidad','Documentos'],closeLink]:[['Informes por fecha','Informes','Parte diario'],['Dossier','Informes','Dossier']]),...(admin()?[['⚙ Administración','Administración','']]:[])];
 bar.innerHTML=link([quality?'⌕ Buscar TAG, línea o documento':'⌕ Buscar TAG o documento','Inicio','Buscar'])+'<nav style="display:grid;gap:4px" aria-label="Secciones">'+links.map(link).join('')+'</nav><details><summary style="padding:12px;cursor:pointer">Herramientas</summary><div style="display:grid">'+tools.map(link).join('')+'</div></details>';
 bar.onclick=e=>{
  const b=e.target.closest('[data-group]');if(!b)return;
  const g=b.dataset.group;
  open(g,g==='Administración'?undefined:b.dataset.view).catch(e=>alert(e.message))
 }
}
function inlineTools(){
 punchLinks();
 for(const [section,g,items] of [['control',matrixGroup(),mod()==='quality'?['ITR']:['ITR','Nuevo registro']],['punch','Punch List',['Punch']]]){
  const host=id(section);if(!host)continue;
  let box=host.querySelector('.fcInlineActions');
  if(box?.dataset.owner===liveOwner)continue;
  if(!box){box=document.createElement('div');box.className='fcInlineActions';host.prepend(box)}
  box.dataset.owner=liveOwner;
  box.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin:8px 0';
  box.innerHTML=items.filter(t=>t!=='Nuevo registro'||access[mod()]==='edit').map(t=>'<button class="btn" type="button" data-fc="'+esc(t)+'">'+esc((t==='Nuevo registro'?'':'Ver ')+(({'Juntas y spools':'Piping',Punch:'evidencias de punch'})[t]||t))+'</button>').join('');
  box.onclick=e=>{if(e.target.dataset.fc==='Punch')selectedPunch=null;if(e.target.dataset.fc==='ITR')filters[pid+mod()+'ITR']='';if(e.target.dataset.fc)open(e.target.dataset.fc==='Juntas y spools'?'Piping':g,e.target.dataset.fc).catch(e=>alert(e.message))}
 }
}
function install(){
 const menu=q('#flecapModernSidebar .fm-menu');
 if(!menu)return;
 if(dlg.open&&(user!==window.PECOM_CURRENT_EMAIL||scope!==mod()||pid!==(localStorage.getItem('flecap_active_project_v1')||'legacy'))){generation++;dirty=false;dlg.close();dlg.replaceChildren()}
 if(!window.PECOM_CURRENT_EMAIL||!sb()){id('fcPipeExtras')?.remove();selectedPunch=null;if(compact)document.querySelectorAll('.fcInlineActions').forEach(el=>el.remove());focusTag='';taskIndex.clear();tagIndex.clear();if(id('fcMenu')){id('fcMenu').remove();menu.classList.remove('fcLegacy');window.fcLive=[];window.fcSpools=spoolRows=[];user='';liveOwner='';dlg.close();dlg.replaceChildren()}return}
 let key=[window.PECOM_CURRENT_EMAIL,window.PECOM_ROLE,mod(),document.body.dataset.flecapModuleAccess].join(':');
 if(id('fcMenu')?.dataset.key===key){if(compact){setupTracking();inlineTools()}return}
 user=window.PECOM_CURRENT_EMAIL;
 let p=state.flecapModulePermissions?.[user.toLowerCase()]||{};
 access=admin()?{quality:'edit',precom:'edit'}:{quality:p.quality||'none',precom:p.precom||'none'};
 access[mod()]=document.body.dataset.flecapModuleAccess||access[mod()];
 if(admin())access[mod()]='edit';else if(window.PECOM_ROLE==='viewer')for(const m of Object.keys(access))if(access[m]==='edit')access[m]='view';
 if(liveOwner!==key){id("fcPipeExtras")?.remove();selectedPunch=null;liveOwner=key;window.fcLive=[];window.fcSpools=spoolRows=[];piping()}
 let bar=id('fcMenu')||document.createElement('div');bar.id='fcMenu';bar.dataset.key=key;
 bar.innerHTML=button('Ficha TAG','quick')+Object.keys(groups).filter(g=>g==='Administración'?admin():g==='Precomisionado'?access.precom!=='none':['Calidad','Piping'].includes(g)?access.quality!=='none':true).map(g=>button(g,'group')).join('');
 bar.onclick=e=>{if(e.target.dataset.fc)(e.target.dataset.fc==='quick'?open('Inicio','Ficha TAG'):open(e.target.textContent)).catch(e=>alert(e.message))};
 if(compact){compactMenu(bar);inlineTools()}
 menu.before(bar);menu.classList.add('fcLegacy')
}

const keyOf=v=>norm(String(v??'').trim()),closed=d=>keyOf(d['Estado SC'])==='closed';
let focusTag='',tagIndex=new Map(),taskIndex=new Map();
function prepare(){
 tagIndex=new Map();taskIndex=new Map();
 for(const t of state.tags||[])if(t.tag)tagIndex.set(keyOf(t.tag),t);
 for(const r of rows)if(r.sc){
 const k=keyOf(r.data.TAG);if(!k)continue;
 if(!taskIndex.has(k))taskIndex.set(k,[]);
 taskIndex.get(k).push(r.data);
 }
 if(!smartQuality())return;
 for(const r of rows)if(r.kind==='Campo'){
 const d=r.data, ref=keyOf(d.ITR),all=taskIndex.get(keyOf(d.TAG))||[];
 const tasks=ref?all.filter(x=>keyOf(x['Task ID'])===ref):all;
 r.original={...d};
 if(!tasks.length||ref&&tasks.length!==1||tasks.some(x=>!keyOf(x['Estado SC']))){d.Calidad='Sin verificar';d.Smart='Revisar TAG / Task ID';continue}
 const n=tasks.filter(closed).length;
 d.Calidad=n===tasks.length?'Finalizada':n?'En proceso de carga en SC':'Pendiente';
 d.Smart=n===tasks.length?'Firmado':n+' / '+tasks.length+' cerrados';
 d.Base=ref?'Task ID '+d.ITR:'Todos los ITR del TAG';
 }
}
function readiness(punch){
 const groups=new Map(),result=[];
 function groupOf(s,b){let k=JSON.stringify([keyOf(s),keyOf(b)]);if(!groups.has(k))groups.set(k,{Sistema:s,Subsistema:b,tags:[],docs:[]});return groups.get(k)}
 for(const t of tagIndex.values())groupOf(t.sistema,t.subsistema).tags.push(t);
 for(const r of rows)if(r.kind==='Cierre')groupOf(r.data.Sistema,r.data.Subsistema).docs.push(r.data);
 const punches=new Map();
 for(const r of punch)if(r.data.Estado==='Abierto'){const k=keyOf(r.data.TAG);if(!punches.has(k))punches.set(k,[]);punches.get(k).push(r.data)}
 for(const g of groups.values()){
 const {Sistema,Subsistema,tags,docs}=g,issues=[];
 let total=0,done=0;
 if(!Sistema||!Subsistema||!tags.length)issues.push('Verificar asignación de sistema y TAG');
 for(const t of tags){
 const k=keyOf(t.tag);
 const checks=smartQuality()?(taskIndex.get(k)||[]).map(d=>[closed(d),d.Registro||d['Task ID'],d.Responsable]):applicableMasters(t).map(m=>{const i=inst(t,m);return [i.estado==='REALIZADO',m.nombre||m.id,i.responsable]});
 if(!checks.length)issues.push(t.tag+' · Sin registros vinculados');
 for(const [ok,name,owner] of checks){total++;if(ok)done++;else issues.push([t.tag,name,owner].filter(Boolean).join(' · '))}
 for(const p of punches.get(k)||[])issues.push([t.tag,'Punch '+(p.Clase||'sin clase'),p.Punch,p.Responsable].filter(Boolean).join(' · '));
 }
 for(const type of ['MC','RFC','Dossier','RFSU','Acta']){
 const matches=docs.filter(d=>d.Tipo===type);
 if(!matches.length)issues.push(type+' sin vincular');
 for(const d of matches)if(d.Estado!=='Firmado')issues.push([type,d.Número,d.Estado,d.Responsable].filter(Boolean).join(' · '));
 }
 result.push({kind:'Revisión',data:{Sistema,Subsistema,Registros:done+' / '+total,Estado:issues.length?'Revisar':'Para validación',Detalle:issues.join('\n')||'Verificar con responsable de entrega'}});
 }
 return result
}
function ficha(punch){
 const list=rows.concat(punch),tags=new Map([...tagIndex].map(([k,t])=>[k,t.tag]));
 for(const r of list)if(r.data.TAG)tags.set(keyOf(r.data.TAG),r.data.TAG);
 const t=tagIndex.get(keyOf(focusTag)),active=tags.get(keyOf(focusTag));
 const data=active?list.filter(r=>keyOf(r.data.TAG)===keyOf(active)||r.kind==='Cierre'&&t?.subsistema&&keyOf(r.data.Subsistema)===keyOf(t.subsistema)&&keyOf(r.data.Sistema)===keyOf(t.sistema)):[];
 const tasks=data.filter(r=>r.sc),n=tasks.filter(r=>closed(r.data)).length;
 id('fcBody').innerHTML='<div class="fcBar"><input type="search" id="fcTagQuery" aria-label="Buscar TAG" placeholder="Escribí el TAG o usá un lector" value="'+esc(active)+'">'+button('Leer QR','qr')+button('Actualizar','reload')+'</div><div id="fcChoices"></div><div id="fcDetail"></div>';
 const input=id('fcTagQuery'),choices=id('fcChoices');
 function choose(v){focusTag=v;ficha(punch)}
 input.oninput=()=>{
 id('fcDetail').replaceChildren();choices.replaceChildren();
 const hits=[...tags].filter(([k])=>k.includes(keyOf(input.value))).slice(0,30);
 if(!hits.length)choices.textContent='Sin coincidencias en este módulo';
 for(const [,v] of hits){const b=document.createElement('button');b.textContent=v;b.onclick=()=>choose(v);choices.append(b)}
 };
 input.onkeydown=e=>{if(e.key==='Enter'){const v=tags.get(keyOf(input.value));if(v)choose(v);else if(choices.children.length===1)choices.firstChild.click()}};
 if(!active){input.oninput();return}
 selection=data;
 id('fcDetail').innerHTML='<h3>'+esc([active,t?.descripcion,t?.sistema,t?.subsistema].filter(Boolean).join(' · '))+'</h3><p>'+esc((smartQuality()?n+' / '+tasks.length+' ITR cerrados en Smart · ':'')+data.filter(r=>r.kind==='Pendiente'&&r.data.Estado==='Abierto').length+' punch abiertos')+'</p><div class="fcBar">'+button('Excel','xls')+(access[scope]==='edit'?button('Agregar evidencia de punch','evidence')+(scope==='quality'?button('Registrar actividad','activity'):''):'')+'</div>'+data.map((r,i)=>'<article class="fcItem"><b>'+esc(r.sc?'Smart Completions':r.kind)+'</b> '+esc([r.data.Registro||r.data.Título||r.data.Actividad||r.data.Descripción||r.data.Tipo||r.data.Acción||r.data.Paquete,r.data['Estado SC']||r.data.Estado||r.data.Resultado,r.data.Construcción,r.data.Calidad,r.data.Responsable,alertOf(r.data)].filter(Boolean).join(' · '))+(r.id?button('Ver','row'+i):'')+'</article>').join('')+(data.length?'':'Sin actividades asociadas.');
}
async function scan(){
 if(!window.BarcodeDetector||!navigator.mediaDevices)throw Error('Este navegador no admite lectura QR. Ingresá el TAG o usá un lector externo.');
 const input=id('fcTagQuery'),reader=new BarcodeDetector({formats:['qr_code']}),video=document.createElement('video'),stop=document.createElement('button');
 const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}});
 try{
 video.srcObject=stream;video.playsInline=true;video.style.width='100%';stop.textContent='Cancelar lectura';stop.onclick=()=>video.remove();input.parentElement?.after(video,stop);
 if(!video.isConnected)return;await video.play();
 const end=Date.now()+20000;
 while(video.isConnected&&dlg.open&&Date.now()<end){
 const [code]=await reader.detect(video);
 if(code&&input.isConnected){input.value=code.rawValue.trim();input.oninput();input.onkeydown({key:'Enter'});break}
 await new Promise(resolve=>setTimeout(resolve,220))
 }
 }finally{stream.getTracks().forEach(t=>t.stop());video.remove();stop.remove()}
}

let refreshSmartMatrix=()=>{};
const smartQuality=()=>pid==='rio-tinto-cm6003'&&mod()==='quality';
if(pid==='rio-tinto-cm6003'){
 const originalApplicable=applicableMasters,originalInst=inst;
 applicableMasters=function(t){
  if(!smartQuality())return originalApplicable(t);
  return state.masters.filter(m=>t.scIds?.[m.id]&&m.origen_columna===m.id);
 };
 inst=function(t,m){
  if(!smartQuality()||!t.scIds?.[m.id])return originalInst(t,m);
  return {tag:t.tag,master_id:m.id,estado:t.matriz[m.id]===1?'REALIZADO':'PENDIENTE',documento:t.scIds[m.id],fecha:'',responsable:'',observacion:'Smart Completions',checklist:{},tiene_adjunto:false,nombre_adjunto:''}
 };
 document.addEventListener('click',async e=>{
  if(!smartQuality())return;
  const el=e.target.closest('#control [data-record],#control [data-remove-record],#control [data-add-record]');
  if(!el)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(!el.dataset.record){alert('Las asignaciones de Calidad se administran en Smart Completions.');return}
  const [tag,model]=el.dataset.record.split('|||');
  const task=state.tags.find(t=>t.tag===tag)?.scIds?.[model];
  if(!task)return;
  filters[pid+'qualityITR']=task;
  try{await open('Calidad','ITR')}catch(err){alert(err.message)}
 },true);
}

function pipingRows(groups,tags){
 const key=v=>String(v||'').trim().toUpperCase().replace(/\s+/g,'');
 const known=new Set(tags.map(t=>key(t.tag))), map=new Map();
 for(const [area,line,ref,material] of groups){
  for(const part of String(line||'').split('/')){
   const tag=part.trim(), k=key(tag);
   if(!/^\d{4}-.+/.test(tag)||known.has(k))continue;
   if(!map.has(k))map.set(k,{tag,details:new Set()});
   map.get(k).details.add([area,material,ref].filter(Boolean).join(' · '));
  }
 }
 return Array.from(map.values(),r=>({tag:r.tag,description:[...r.details].join(' / ')}))
}
if(pid==='rio-tinto-cm6003'){
 let owner='',source=[],lines=[],lastTags=null,lastCount=-1,next=0,serial=0,limit=5,previous='',failed=false;
 const permitted=()=>smartQuality()&&user&&user===window.PECOM_CURRENT_EMAIL&&['view','edit'].includes(access.quality)&&sb();
 const style=document.createElement('style');style.textContent='#fcMatrixLines[data-results] + #tagBoard > .empty{display:none!important}';document.head.append(style);
 
// Estados de la matriz de Calidad. El avance se calcula solo con Closed.
const scLabels={
 created:['Pendientes','Pendiente','#aab7c6'],started:['Iniciados','Iniciado','#facc15'],
 closed:['Cerrados','Cerrado','#4ade80'],rejected:['Rechazados','Rechazado','#f87171'],
 submitted:['Presentados','Presentado','#60baff'],completed:['Completados sin cierre','Completado sin cierre','#5ed9de'],
 unknown:['Sin verificar','Sin verificar','#d2a9ff']
};
let scOwner='',scEpoch=0,scNext=0,scSnapshot=null,scFailed=false;
const scCss=document.createElement('style');
scCss.textContent=`
body:not([data-flecap-module="precom"]) #modernTitle #fcSmartTotals + #modernKpis,
body:not([data-flecap-module="precom"]) #modernTitle #fcSmartLegend + .fxd-state,
body:not([data-flecap-module="precom"]) #control .reg[data-fc-smart] .state{display:none!important}
#fcSmartTotals{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr));gap:8px;margin:10px 0}
#fcSmartTotals>div{background:#10293d;border-radius:10px;border-left:4px solid var(--sc);padding:12px;color:#e6eef6;font-size:13px}
#fcSmartTotals b{display:block;font-size:23px;color:var(--sc);margin:4px 0}
body:not([data-flecap-module="precom"]) #modernTitle #fcSmartLegend ~ .fxd-state-metrics{display:none!important}
#fcSmartLegend{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:12px 18px;padding:8px 0}
#fcSmartLegend .scRing{position:relative;flex:0 0 136px;height:136px;display:grid;place-content:center;text-align:center;font-size:12px}
#fcSmartLegend .scRing::before{content:"";position:absolute;inset:0;border-radius:50%;background:var(--segments);mask:radial-gradient(circle closest-side,transparent 70%,black 71%)}
#fcSmartLegend .scRing strong{font-size:22px;line-height:1.3;font-variant-numeric:tabular-nums;color:inherit}
#fcSmartLegend .scKeys{flex:1 1 222px;min-width:0;font-size:13px}
#fcSmartLegend .scKeys b{white-space:nowrap;font-variant-numeric:tabular-nums}
#fcSmartLegend p{display:flex;justify-content:space-between;gap:6px;margin:8px 0;border-left:4px solid var(--sc);padding-left:8px}
body:not([data-flecap-module="precom"]) #control #tagBoard .reg[data-fc-smart]{border:2px solid var(--sc)!important;background:color-mix(in srgb,var(--sc) 12%,#102438)!important;color:#eef6ff!important}
#control #tagBoard .reg[data-fc-smart]::after{content:attr(data-fc-smart);display:block;font-weight:700;background:var(--sc);color:#081e30;padding:4px 8px;border-radius:6px;margin-top:5px;font-size:12px}
body[data-flecap-module="precom"] #fcSmartTotals,body[data-flecap-module="precom"] #fcSmartLegend,body[data-flecap-module="precom"] #control #tagBoard .reg[data-fc-smart]::after{display:none!important}`;
document.head.append(scCss);
function scCurve(records){
 const daily=new Map();let missing=0;
 for(const {data:d} of records){
  if(!closed(d))continue;
  const raw=String(d.Cierre||'').trim().split(/[T ]/)[0];
  const date=/^\d{4}-\d\d-\d\d$/.test(raw)?raw:raw.replace(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/,(_,a,b,y)=>y+'-'+b.padStart(2,'0')+'-'+a.padStart(2,'0'));
  const t=Date.parse(date+'T00:00:00Z');
  if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==date){missing++;continue}
  daily.set(t,(daily.get(t)||0)+1)
 }
 const days=[...daily.keys()].sort((a,b)=>a-b),first=days[0],last=days.at(-1);
 const label=t=>new Date(t).toISOString().slice(0,10).split('-').reverse().join('/');
 let sum=0,path='',dots='';
 for(const t of days){
  sum+=daily.get(t);
  const x=first===last?260:32+451*(t-first)/(last-first),y=119-94*sum/records.length;
  path+=(path?' H'+x+' V':'M'+x+' ')+y;
  dots+='<circle cx="'+x+'" cy="'+y+'" r="3" fill="#52e3ae"><title>'+label(t)+' · '+daily.get(t)+' cierres · '+sum+' acumulados</title></circle>'
 }
 const graph=days.length?'<svg role="img" aria-label="ITR cerrados acumulados por fecha" viewBox="0 0 520 150" style="display:block;width:100%;max-height:205px;margin:auto;font:14px system-ui;fill:#cfdeea"><path stroke="#426074" d="M32 119H483"/><text x="24" y="123" text-anchor="end">0</text><path stroke="#52e3ae" stroke-width="3" fill="none" d="'+path+'"/>'+dots+'<text x="32" y="142">'+label(first)+'</text>'+(first===last?'':'<text x="483" y="142" text-anchor="end">'+label(last)+'</text>')+'<text x="'+(first===last?260:483)+'" y="'+(110-94*sum/records.length)+'" text-anchor="middle">'+(100*sum/records.length).toFixed(2).replace('.',',')+'%</text></svg>':'<p>Sin cierres con fecha para graficar.</p>';
 return '<div id="fcCurve" style="grid-column:1/-1;--sc:#52e3ae;min-width:0"><strong>Avance acumulado de registros · Smart</strong> · '+sum+' de '+records.length+' ITR con cierre fechado'+graph+(missing?'<small>'+missing+' sin fecha válida de cierre. Se cuentan en el total de cerrados y quedan fuera de la curva.</small>':'')+'</div>'
}
function scSummary(records){
 const byId=new Map(),counts=Object.fromEntries(Object.keys(scLabels).map(k=>[k,0]));
 for(const {data:d} of records){
  const task=String(d['Task ID']??'').trim(),raw=keyOf(d['Estado SC']),key=Object.hasOwn(scLabels,raw)?raw:'unknown';
  if(!task||byId.has(task))throw Error('Task ID faltante o repetido');
  byId.set(task,{tag:keyOf(d.TAG),key});counts[key]++
 }
 const total=records.length,fmt=n=>n.toLocaleString('es-AR'),pct=n=>total?(100*n/total).toFixed(2).replace('.',',')+' %':'—';
 const keys=Object.keys(counts).filter(k=>counts[k]||['created','started','closed','rejected'].includes(k));
 const cards='<div style="--sc:#75caff">Avance de Calidad<b>'+pct(counts.closed)+'</b>'+fmt(counts.closed)+' de '+fmt(total)+' ITR</div>'+
 keys.map(k=>'<div style="--sc:'+scLabels[k][2]+'">'+scLabels[k][0]+'<b>'+fmt(counts[k])+'</b>'+pct(counts[k])+'</div>').join('');
 let cumulative=0;
 const segments=keys.filter(k=>counts[k]).map(k=>{
  const start=100*cumulative/total;
  cumulative+=counts[k];
  return scLabels[k][2]+' '+start+'% '+100*cumulative/total+'%'
 });
 const ring=segments.length>1?'conic-gradient('+segments.join(',')+')':segments[0]?.split(' ')[0]||'#617489';
 const legend='<div class="scRing" style="--segments:'+ring+'"><strong>'+fmt(total)+'</strong><span>Total ITR</span></div><div class="scKeys">'+keys.map(k=>'<p style="--sc:'+scLabels[k][2]+'">'+scLabels[k][0]+'<b>'+fmt(counts[k])+' · '+pct(counts[k])+'</b></p>').join('')+'</div>';
 return {byId,cards:cards+scCurve(records),legend}
}
function scPlace(anchor,name,html){
 let box=id(name);
 if(!anchor||!html){box?.remove();return}
 if(!box){box=document.createElement('div');box.id=name}
 if(anchor.previousElementSibling!==box)anchor.before(box);
 if(box._html!==html){box.innerHTML=html;box._html=html}
}
function scPaint(){
 const snap=permitted()&&scOwner===user?scSnapshot:null;
 const warning=scFailed&&snap?'<small>No se pudo actualizar. Se muestra la última consulta.</small>':'';
 scPlace(id('modernKpis'),'fcSmartTotals',snap?snap.cards+warning:'');
 scPlace(q('#modernTitle .fxd-state'),'fcSmartLegend',snap?snap.legend:'');
 const tags=new Map((state.tags||[]).map(t=>[t.tag,t]));
 for(const el of document.querySelectorAll('#tagBoard [data-record]')){
  const [tag,model]=el.dataset.record.split('|||'),task=tags.get(tag)?.scIds?.[model];
  if(!snap||!task){if(el.hasAttribute('data-fc-smart')){delete el.dataset.fcSmart;el.style.removeProperty('--sc')}continue}
  const item=snap.byId.get(String(task).trim()),label=scLabels[item?.tag===keyOf(tag)?item.key:'unknown'];
  if(el.dataset.fcSmart!==label[1]){el.dataset.fcSmart=label[1];el.style.setProperty('--sc',label[2])}
 }
}
function scAccept(records){
 scSnapshot=scSummary(records);scFailed=false;scNext=Date.now()+120000;scEpoch++;scPaint()
}
async function scSync(){
 if(!permitted()||scOwner!==user){
  if(scOwner){scSnapshot=null;scEpoch++;scOwner='';scNext=0;scPaint()}
  if(!permitted())return;
  scOwner=user
 }
 if(!id('modernTitle')?.getClientRects().length&&!id('tagBoard')?.getClientRects().length)return;
 if(scSnapshot&&!id('fcSmartTotals')&&id('modernKpis'))scPaint();
 if(Date.now()<scNext)return;
 const token=++scEpoch,records=[];scNext=Infinity;
 try{
  for(;;){
   const {data,error}=await sb().from('fc_sc_tasks').select('data').eq('project_id',pid).eq('module','quality').order('id').range(records.length,records.length+999);
   if(token!==scEpoch)return;
   if(!permitted()||user!==scOwner){scNext=0;return}
   if(error)throw error;
   if(!data.length)break;
   records.push(...data)
  }
  if(!records.length)throw Error('Sin tareas de Smart');
  scAccept(records)
 }catch(e){if(token===scEpoch){scFailed=true;scNext=Date.now()+15000;scPaint();console.warn('Matriz Smart',e.message)}}
}
const scBoard=id('control');
if(scBoard)new MutationObserver(changes=>{
 if(!scSnapshot)return;
 if(changes.some(c=>Array.from(c.addedNodes).some(n=>n.nodeType===1&&(n.matches('#modernKpis,.fxd-state,[data-record]')||n.querySelector('#modernKpis,.fxd-state,[data-record]')))))scPaint()
}).observe(scBoard,{childList:true,subtree:true});
refreshSmartMatrix=records=>{
 if(!permitted()||!records.length)return;
 scOwner=user;
 try{scAccept(records)}catch(e){scNext=0;console.warn(e.message)}
};
setInterval(scSync,1400);

 const originalFilters=populateFilters;
 populateFilters=function(){
  const f=id('filterDisc'),keep=f?.value==='Piping';
  originalFilters();
  if(f&&permitted()){
   if(!Array.from(f.options).some(o=>o.value==='Piping'))f.add(new Option('Piping','Piping'));
   if(keep)f.value='Piping'
  }
 };
 function drawMatrixLines(){
  const board=id('tagBoard');
  let box=id('fcMatrixLines');
  if(!board||!permitted()||owner!==user){box?.remove();return}
  const disc=id('filterDisc')?.value,term=keyOf(searchTag.value);
  if((!disc&&!term)||(disc&&disc!=='Piping')||filterSys.value||filterSub.value||['PENDING','DONE','OBS'].includes(quick)){
   box?.remove();return
  }
  if(lastTags!==state.tags||lastCount!==state.tags.length){
   lastTags=state.tags;lastCount=lastTags.length;lines=pipingRows(source,lastTags)
  }
  const matches=term?lines.filter(r=>keyOf(r.tag+' '+r.description).includes(term)):lines;
  if(!matches.length&&!failed){box?.remove();return}
  if(!box){
   box=document.createElement('details');box.id='fcMatrixLines';box.style.cssText='margin:10px 0;padding:10px;border:1px solid #4286a766;border-radius:10px';
   board.before(box);previous=''
  }
  const signature=JSON.stringify([term,disc]);
  if(signature!==previous){previous=signature;limit=term||disc?20:5;box.open=true}
  const html='<summary style="cursor:pointer;font-weight:600">Piping · '+matches.length+' líneas adicionales sin ITR asociado'+(failed?' · Error al actualizar el cómputo':'')+'</summary>'+
    matches.slice(0,limit).map(r=>'<div style="padding:8px 0;border-top:1px solid #4286a733;overflow-wrap:anywhere"><b>'+esc(r.tag)+'</b> <small>'+esc(r.description)+'</small></div>').join('')+
    (matches.length>limit?'<button type="button" class="btn">Mostrar más líneas</button>':'');
  if(box._content!==html){box.innerHTML=html;box._content=html;const b=box.querySelector('button');if(b)b.onclick=()=>{limit+=100;drawMatrixLines()}}
  box.toggleAttribute('data-results',!!matches.length)
 }
 function syncMatrixLines(){
  if(!permitted()||owner!==user){
   owner='';source=[];lines=[];lastTags=null;next=0;serial++;failed=false;id('fcMatrixLines')?.remove();
   if(!permitted())return;
   owner=user;const f=id('filterDisc');if(f&&!Array.from(f.options).some(o=>o.value==='Piping'))f.add(new Option('Piping','Piping'))
  }
  if(!id('tagBoard')?.getClientRects().length)return;
  drawMatrixLines();
  if(Date.now()<next)return;
  next=Infinity;const token=++serial;
  getLines().then(groups=>{
   if(token!==serial)return;
   source=groups;lastTags=null;failed=false;
  }).catch(()=>{if(token===serial)failed=true}).finally(()=>{
   if(token===serial){next=Date.now()+(failed?15000:120000);drawMatrixLines()}
  })
 }
 const watchBoard=()=>{lastTags=null;drawMatrixLines()};
 if(id('tagBoard'))new MutationObserver(watchBoard).observe(id('tagBoard'),{childList:true});
 setInterval(syncMatrixLines,1400);
}

setInterval(install,1400);install();
})();

