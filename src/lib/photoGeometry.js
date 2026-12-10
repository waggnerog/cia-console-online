// The fit scale is relative to the available viewport, not the image width.
export function photoGeometry(viewWidth,viewHeight,naturalWidth,naturalHeight,rotation=0,zoom=1){
  if(![viewWidth,viewHeight,naturalWidth,naturalHeight,zoom].every(n=>Number.isFinite(n)&&n>0))return null;
  const angle=((rotation%360)+360)%360;
  if(![0,90,180,270].includes(angle))return null;
  const swapped=angle===90||angle===270;
  const rw=swapped?naturalHeight:naturalWidth,rh=swapped?naturalWidth:naturalHeight;
  const fit=Math.min(viewWidth/rw,viewHeight/rh,1);
  const scale=fit*zoom;
  const width=naturalWidth*scale,height=naturalHeight*scale;
  return {width,height,angle,canvasWidth:Math.max(viewWidth,Math.ceil((swapped?height:width)-1e-8)),canvasHeight:Math.max(viewHeight,Math.ceil((swapped?width:height)-1e-8))};
}
