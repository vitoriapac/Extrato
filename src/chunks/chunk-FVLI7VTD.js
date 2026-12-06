/* Arquivo gerado. Edite os modulos em src/, nao este bundle. */
var o=/^[A-Z0-9_-]{3,32}$/;function r(e){if(typeof e!="string")return null;let n=e.trim().toUpperCase().replace(/[^A-Z0-9_-]/g,"");return o.test(n)?n:null}function t(e){return`R$ ${(Math.max(0,Math.round(e))/100).toFixed(2).replace(".",",")}`}export{r as a,t as b};
