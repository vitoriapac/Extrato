/* Arquivo gerado. Edite os modulos em src/, nao este bundle. */
function o(n){if(n==null||n===""||!Number.isFinite(Number(n)))return"—";let t=Math.round(Math.abs(Number(n))),u=Math.floor(t/60),r=t%60;return(Number(n)<0?"−":"")+(u?u+" h"+(r?" "+r+" min":""):r+" min")}function i(n){return n==null?"Sem base comparável":(Number(n)>0?"+":"")+o(n)}export{o as a,i as b};
