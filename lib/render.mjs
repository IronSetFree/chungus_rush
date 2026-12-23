export function renderPage(template,source){
  return template.replace('<script src="engine.js"></script>',()=>'<script>'+source.replace(/^export \{.*\};?$/m,'')+'</script>');
}
