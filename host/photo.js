// Turns a picture file into plain pixels, halved a number of times. In the worker this costs no frame, and
// plain pixels can be handed to the graphics card in small pieces.
export async function pixels(file,halved){
  let image=await createImageBitmap(file,{premultiplyAlpha:'none'})
  if(halved){
    const whole=image
    image=await createImageBitmap(whole,{resizeWidth:whole.width>>halved,resizeHeight:whole.height>>halved,resizeQuality:'high',premultiplyAlpha:'none'})
    whole.close()
  }
  const {width,height}=image, canvas=globalThis.OffscreenCanvas?new OffscreenCanvas(width,height):Object.assign(document.createElement('canvas'),{width,height})
  const flat=canvas.getContext('2d',{willReadFrequently:true})
  flat.drawImage(image,0,0)
  image.close()
  return {width,height,data:flat.getImageData(0,0,width,height).data}
}
