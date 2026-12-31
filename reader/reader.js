/* Comxow/COMXOW, creada por A. Gavina Costero  2026, contacto@comxow.com */
/*
 * Librerías y código de terceros utilizados en este proyecto:
 *
 * - omggif (GIF encoder/decoder)
 *     Autor: Dean McNamee <dean@gmail.com>
 *     Licencia: MIT
 *     https://github.com/deanm/omggif
 *
 * - pako (compresión zlib/gzip)
 *     Autores: Andrei Tuputcyn, Vitaly Puzrin y colaboradores (Nodeca project)
 *     Licencia: MIT
 *     https://github.com/nodeca/pako
 *
 * - UPNG.js (codificador/decodificador PNG)
 *     Autor: Ivan Kutskir
 *     Licencia: MIT
 *     https://github.com/photopea/UPNG.js
 *
 * - LZW decompression (puerto JavaScript de implementación Java)
 *     Referencia original: https://gist.github.com/devunwired/4479231
 *     Licencia: dominio público / uso libre
 *
 * - Trix (editor de texto enriquecido)
 *     Autor: 37signals, LLC (Basecamp) — Javan Makhmali y Sam Stephenson
 *     Licencia: MIT
 *     https://trix-editor.org/  ·  https://github.com/basecamp/trix
 *
 * - gifuct-js (decodificador de GIF animados; incluido dentro de editor.js y de reader/reader.js)
 *     Autor: Matt Way
 *     Licencia: MIT
 *     https://github.com/matt-way/gifuct-js
 *
 * - js-binary-schema-parser (analizador de esquemas binarios; parte de gifuct-js)
 *     Autor: Matt Way
 *     Licencia: MIT
 *     https://github.com/matt-way/jsBinarySchemaParser
 *
 * - jsgif (función de desentrelazado de GIF; parte de gifuct-js)
 *     Autor: Shachaf Ben-Kiki
 *     Licencia: MIT
 *     https://github.com/shachaf/jsgif
 */
/* ============================================================
   ComXow Reader — Reproductor externo standalone
   Canvas idéntico al visor interno del editor.
   ============================================================ */

/* ── gifuct-js embebido (MIT, Matt Way github.com/matt-way/gifuct-js) ── */
var _gm = {};
function _gr(id) { return _gm[id]; }
function _gl(id, fn) {
  try { var e={}; fn(e,_gr); _gm[id]=e; }
  catch(err) { console.error('[gifuct] mod '+id+' err:',err); _gm[id]={}; }
}
_gl(4,function(exports,_gr){
"use strict";


Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.readBits = exports.readArray = exports.readUnsigned = exports.readString = exports.peekBytes = exports.readBytes = exports.peekByte = exports.readByte = exports.buildStream = void 0;

// Default stream and parsers for Uint8TypedArray data type
var buildStream = function buildStream(uint8Data) {
  return {
    data: uint8Data,
    pos: 0
  };
};

exports.buildStream = buildStream;

var readByte = function readByte() {
  return function (stream) {
    return stream.data[stream.pos++];
  };
};

exports.readByte = readByte;

var peekByte = function peekByte() {
  var offset = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : 0;
  return function (stream) {
    return stream.data[stream.pos + offset];
  };
};

exports.peekByte = peekByte;

var readBytes = function readBytes(length) {
  return function (stream) {
    return stream.data.subarray(stream.pos, stream.pos += length);
  };
};

exports.readBytes = readBytes;

var peekBytes = function peekBytes(length) {
  return function (stream) {
    return stream.data.subarray(stream.pos, stream.pos + length);
  };
};

exports.peekBytes = peekBytes;

var readString = function readString(length) {
  return function (stream) {
    return Array.from(readBytes(length)(stream)).map(function (value) {
      return String.fromCharCode(value);
    }).join('');
  };
};

exports.readString = readString;

var readUnsigned = function readUnsigned(littleEndian) {
  return function (stream) {
    var bytes = readBytes(2)(stream);
    return littleEndian ? (bytes[1] << 8) + bytes[0] : (bytes[0] << 8) + bytes[1];
  };
};

exports.readUnsigned = readUnsigned;

var readArray = function readArray(byteSize, totalOrFunc) {
  return function (stream, result, parent) {
    var total = typeof totalOrFunc === 'function' ? totalOrFunc(stream, result, parent) : totalOrFunc;
    var parser = readBytes(byteSize);
    var arr = new Array(total);

    for (var i = 0; i < total; i++) {
      arr[i] = parser(stream);
    }

    return arr;
  };
};

exports.readArray = readArray;

var subBitsTotal = function subBitsTotal(bits, startIndex, length) {
  var result = 0;

  for (var i = 0; i < length; i++) {
    result += bits[startIndex + i] && Math.pow(2, length - i - 1);
  }

  return result;
};

var readBits = function readBits(schema) {
  return function (stream) {
    var _byte = readByte()(stream); // convert the byte to bit array


    var bits = new Array(8);

    for (var i = 0; i < 8; i++) {
      bits[7 - i] = !!(_byte & 1 << i);
    } // convert the bit array to values based on the schema


    return Object.keys(schema).reduce(function (res, key) {
      var def = schema[key];

      if (def.length) {
        res[key] = subBitsTotal(bits, def.index, def.length);
      } else {
        res[key] = bits[def.index];
      }

      return res;
    }, {});
  };
};

exports.readBits = readBits;
});
_gl(3,function(exports,_gr){
"use strict";


Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.loop = exports.conditional = exports.parse = void 0;

var parse = function parse(stream, schema) {
  var result = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : {};
  var parent = arguments.length > 3 && arguments[3] !== undefined ? arguments[3] : result;

  if (Array.isArray(schema)) {
    schema.forEach(function (partSchema) {
      return parse(stream, partSchema, result, parent);
    });
  } else if (typeof schema === 'function') {
    schema(stream, result, parent, parse);
  } else {
    var key = Object.keys(schema)[0];

    if (Array.isArray(schema[key])) {
      parent[key] = {};
      parse(stream, schema[key], result, parent[key]);
    } else {
      parent[key] = schema[key](stream, result, parent, parse);
    }
  }

  return result;
};

exports.parse = parse;

var conditional = function conditional(schema, conditionFunc) {
  return function (stream, result, parent, parse) {
    if (conditionFunc(stream, result, parent)) {
      parse(stream, schema, result, parent);
    }
  };
};

exports.conditional = conditional;

var loop = function loop(schema, continueFunc) {
  return function (stream, result, parent, parse) {
    var arr = [];

    while (continueFunc(stream, result, parent)) {
      var newParent = {};
      parse(stream, schema, result, newParent);
      arr.push(newParent);
    }

    return arr;
  };
};

exports.loop = loop;
});
_gl(6,function(exports,_gr){
"use strict";


Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.lzw = void 0;

/**
 * javascript port of java LZW decompression
 * Original java author url: https://gist.github.com/devunwired/4479231
 */
var lzw = function lzw(minCodeSize, data, pixelCount) {
  var MAX_STACK_SIZE = 4096;
  var nullCode = -1;
  var npix = pixelCount;
  var available, clear, code_mask, code_size, end_of_information, in_code, old_code, bits, code, i, datum, data_size, first, top, bi, pi;
  var dstPixels = new Array(pixelCount);
  var prefix = new Array(MAX_STACK_SIZE);
  var suffix = new Array(MAX_STACK_SIZE);
  var pixelStack = new Array(MAX_STACK_SIZE + 1); // Initialize GIF data stream decoder.

  data_size = minCodeSize;
  clear = 1 << data_size;
  end_of_information = clear + 1;
  available = clear + 2;
  old_code = nullCode;
  code_size = data_size + 1;
  code_mask = (1 << code_size) - 1;

  for (code = 0; code < clear; code++) {
    prefix[code] = 0;
    suffix[code] = code;
  } // Decode GIF pixel stream.


  var datum, bits, count, first, top, pi, bi;
  datum = bits = count = first = top = pi = bi = 0;

  for (i = 0; i < npix;) {
    if (top === 0) {
      if (bits < code_size) {
        // get the next byte
        datum += data[bi] << bits;
        bits += 8;
        bi++;
        continue;
      } // Get the next code.


      code = datum & code_mask;
      datum >>= code_size;
      bits -= code_size; // Interpret the code

      if (code > available || code == end_of_information) {
        break;
      }

      if (code == clear) {
        // Reset decoder.
        code_size = data_size + 1;
        code_mask = (1 << code_size) - 1;
        available = clear + 2;
        old_code = nullCode;
        continue;
      }

      if (old_code == nullCode) {
        pixelStack[top++] = suffix[code];
        old_code = code;
        first = code;
        continue;
      }

      in_code = code;

      if (code == available) {
        pixelStack[top++] = first;
        code = old_code;
      }

      while (code > clear) {
        pixelStack[top++] = suffix[code];
        code = prefix[code];
      }

      first = suffix[code] & 0xff;
      pixelStack[top++] = first; // add a new string to the table, but only if space is available
      // if not, just continue with current table until a clear code is found
      // (deferred clear code implementation as per GIF spec)

      if (available < MAX_STACK_SIZE) {
        prefix[available] = old_code;
        suffix[available] = first;
        available++;

        if ((available & code_mask) === 0 && available < MAX_STACK_SIZE) {
          code_size++;
          code_mask += available;
        }
      }

      old_code = in_code;
    } // Pop a pixel off the pixel stack.


    top--;
    dstPixels[pi++] = pixelStack[top];
    i++;
  }

  for (i = pi; i < npix; i++) {
    dstPixels[i] = 0; // clear missing pixels
  }

  return dstPixels;
};

exports.lzw = lzw;
});
_gl(5,function(exports,_gr){
"use strict";


Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.deinterlace = void 0;

/**
 * Deinterlace function from https://github.com/shachaf/jsgif
 */
var deinterlace = function deinterlace(pixels, width) {
  var newPixels = new Array(pixels.length);
  var rows = pixels.length / width;

  var cpRow = function cpRow(toRow, fromRow) {
    var fromPixels = pixels.slice(fromRow * width, (fromRow + 1) * width);
    newPixels.splice.apply(newPixels, [toRow * width, width].concat(fromPixels));
  }; // See appendix E.


  var offsets = [0, 4, 2, 1];
  var steps = [8, 8, 4, 2];
  var fromRow = 0;

  for (var pass = 0; pass < 4; pass++) {
    for (var toRow = offsets[pass]; toRow < rows; toRow += steps[pass]) {
      cpRow(toRow, fromRow);
      fromRow++;
    }
  }

  return newPixels;
};

exports.deinterlace = deinterlace;
});
_gl(2,function(exports,_gr){
"use strict";


Object.defineProperty(exports, "__esModule", {
  value: true
});
exports["default"] = void 0;

var _ = _gr(3);

var _uint = _gr(4);

// a set of 0x00 terminated subblocks
var subBlocksSchema = {
  blocks: function blocks(stream) {
    var terminator = 0x00;
    var chunks = [];
    var streamSize = stream.data.length;
    var total = 0;

    for (var size = (0, _uint.readByte)()(stream); size !== terminator; size = (0, _uint.readByte)()(stream)) {
      // catch corrupted files with no terminator
      if (stream.pos + size >= streamSize) {
        var availableSize = streamSize - stream.pos;
        chunks.push((0, _uint.readBytes)(availableSize)(stream));
        total += availableSize;
        break;
      }

      chunks.push((0, _uint.readBytes)(size)(stream));
      total += size;
    }

    var result = new Uint8Array(total);
    var offset = 0;

    for (var i = 0; i < chunks.length; i++) {
      result.set(chunks[i], offset);
      offset += chunks[i].length;
    }

    return result;
  }
}; // global control extension

var gceSchema = (0, _.conditional)({
  gce: [{
    codes: (0, _uint.readBytes)(2)
  }, {
    byteSize: (0, _uint.readByte)()
  }, {
    extras: (0, _uint.readBits)({
      future: {
        index: 0,
        length: 3
      },
      disposal: {
        index: 3,
        length: 3
      },
      userInput: {
        index: 6
      },
      transparentColorGiven: {
        index: 7
      }
    })
  }, {
    delay: (0, _uint.readUnsigned)(true)
  }, {
    transparentColorIndex: (0, _uint.readByte)()
  }, {
    terminator: (0, _uint.readByte)()
  }]
}, function (stream) {
  var codes = (0, _uint.peekBytes)(2)(stream);
  return codes[0] === 0x21 && codes[1] === 0xf9;
}); // image pipeline block

var imageSchema = (0, _.conditional)({
  image: [{
    code: (0, _uint.readByte)()
  }, {
    descriptor: [{
      left: (0, _uint.readUnsigned)(true)
    }, {
      top: (0, _uint.readUnsigned)(true)
    }, {
      width: (0, _uint.readUnsigned)(true)
    }, {
      height: (0, _uint.readUnsigned)(true)
    }, {
      lct: (0, _uint.readBits)({
        exists: {
          index: 0
        },
        interlaced: {
          index: 1
        },
        sort: {
          index: 2
        },
        future: {
          index: 3,
          length: 2
        },
        size: {
          index: 5,
          length: 3
        }
      })
    }]
  }, (0, _.conditional)({
    lct: (0, _uint.readArray)(3, function (stream, result, parent) {
      return Math.pow(2, parent.descriptor.lct.size + 1);
    })
  }, function (stream, result, parent) {
    return parent.descriptor.lct.exists;
  }), {
    data: [{
      minCodeSize: (0, _uint.readByte)()
    }, subBlocksSchema]
  }]
}, function (stream) {
  return (0, _uint.peekByte)()(stream) === 0x2c;
}); // plain text block

var textSchema = (0, _.conditional)({
  text: [{
    codes: (0, _uint.readBytes)(2)
  }, {
    blockSize: (0, _uint.readByte)()
  }, {
    preData: function preData(stream, result, parent) {
      return (0, _uint.readBytes)(parent.text.blockSize)(stream);
    }
  }, subBlocksSchema]
}, function (stream) {
  var codes = (0, _uint.peekBytes)(2)(stream);
  return codes[0] === 0x21 && codes[1] === 0x01;
}); // application block

var applicationSchema = (0, _.conditional)({
  application: [{
    codes: (0, _uint.readBytes)(2)
  }, {
    blockSize: (0, _uint.readByte)()
  }, {
    id: function id(stream, result, parent) {
      return (0, _uint.readString)(parent.blockSize)(stream);
    }
  }, subBlocksSchema]
}, function (stream) {
  var codes = (0, _uint.peekBytes)(2)(stream);
  return codes[0] === 0x21 && codes[1] === 0xff;
}); // comment block

var commentSchema = (0, _.conditional)({
  comment: [{
    codes: (0, _uint.readBytes)(2)
  }, subBlocksSchema]
}, function (stream) {
  var codes = (0, _uint.peekBytes)(2)(stream);
  return codes[0] === 0x21 && codes[1] === 0xfe;
});
var schema = [{
  header: [{
    signature: (0, _uint.readString)(3)
  }, {
    version: (0, _uint.readString)(3)
  }]
}, {
  lsd: [{
    width: (0, _uint.readUnsigned)(true)
  }, {
    height: (0, _uint.readUnsigned)(true)
  }, {
    gct: (0, _uint.readBits)({
      exists: {
        index: 0
      },
      resolution: {
        index: 1,
        length: 3
      },
      sort: {
        index: 4
      },
      size: {
        index: 5,
        length: 3
      }
    })
  }, {
    backgroundColorIndex: (0, _uint.readByte)()
  }, {
    pixelAspectRatio: (0, _uint.readByte)()
  }]
}, (0, _.conditional)({
  gct: (0, _uint.readArray)(3, function (stream, result) {
    return Math.pow(2, result.lsd.gct.size + 1);
  })
}, function (stream, result) {
  return result.lsd.gct.exists;
}), // content frames
{
  frames: (0, _.loop)([gceSchema, applicationSchema, commentSchema, imageSchema, textSchema], function (stream) {
    var nextCode = (0, _uint.peekByte)()(stream); // rather than check for a terminator, we should check for the existence
    // of an ext or image block to avoid infinite loops
    //var terminator = 0x3B;
    //return nextCode !== terminator;

    return nextCode === 0x21 || nextCode === 0x2c;
  })
}];
var _default = schema;
exports["default"] = _default;
});
_gl(1,function(exports,_gr){
"use strict";


Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.decompressFrames = exports.decompressFrame = exports.parseGIF = void 0;

var _gif = _interopRequireDefault(_gr(2));

var _jsBinarySchemaParser = _gr(3);

var _uint = _gr(4);

var _deinterlace = _gr(5);

var _lzw = _gr(6);

function _interopRequireDefault(obj) { return obj && obj.__esModule ? obj : { "default": obj }; }

var parseGIF = function parseGIF(arrayBuffer) {
  var byteData = new Uint8Array(arrayBuffer);
  return (0, _jsBinarySchemaParser.parse)((0, _uint.buildStream)(byteData), _gif["default"]);
};

exports.parseGIF = parseGIF;

var generatePatch = function generatePatch(image) {
  var totalPixels = image.pixels.length;
  var patchData = new Uint8ClampedArray(totalPixels * 4);

  for (var i = 0; i < totalPixels; i++) {
    var pos = i * 4;
    var colorIndex = image.pixels[i];
    var color = image.colorTable[colorIndex] || [0, 0, 0];
    patchData[pos] = color[0];
    patchData[pos + 1] = color[1];
    patchData[pos + 2] = color[2];
    patchData[pos + 3] = colorIndex !== image.transparentIndex ? 255 : 0;
  }

  return patchData;
};

var decompressFrame = function decompressFrame(frame, gct, buildImagePatch) {
  if (!frame.image) {
    console.warn('gif frame does not have associated image.');
    return;
  }

  var image = frame.image; // get the number of pixels

  var totalPixels = image.descriptor.width * image.descriptor.height; // do lzw decompression

  var pixels = (0, _lzw.lzw)(image.data.minCodeSize, image.data.blocks, totalPixels); // deal with interlacing if necessary

  if (image.descriptor.lct.interlaced) {
    pixels = (0, _deinterlace.deinterlace)(pixels, image.descriptor.width);
  }

  var resultImage = {
    pixels: pixels,
    dims: {
      top: frame.image.descriptor.top,
      left: frame.image.descriptor.left,
      width: frame.image.descriptor.width,
      height: frame.image.descriptor.height
    }
  }; // color table

  if (image.descriptor.lct && image.descriptor.lct.exists) {
    resultImage.colorTable = image.lct;
  } else {
    resultImage.colorTable = gct;
  } // add per frame relevant gce information


  if (frame.gce) {
    resultImage.delay = (frame.gce.delay || 10) * 10; // convert to ms

    resultImage.disposalType = frame.gce.extras.disposal; // transparency

    if (frame.gce.extras.transparentColorGiven) {
      resultImage.transparentIndex = frame.gce.transparentColorIndex;
    }
  } // create canvas usable imagedata if desired


  if (buildImagePatch) {
    resultImage.patch = generatePatch(resultImage);
  }

  return resultImage;
};

exports.decompressFrame = decompressFrame;

var decompressFrames = function decompressFrames(parsedGif, buildImagePatches) {
  return parsedGif.frames.filter(function (f) {
    return f.image;
  }).map(function (f) {
    return decompressFrame(f, parsedGif.gct, buildImagePatches);
  });
};

exports.decompressFrames = decompressFrames;
});

window.parseGIF         = _gm[1].parseGIF;
window.decompressFrames = _gm[1].decompressFrames;
window.GifDecoder = (function(){
  function decode(dataUrl){
    return new Promise(function(res,rej){
      try{
        var b64=dataUrl.split(',')[1],bin=atob(b64),u8=new Uint8Array(bin.length);
        for(var i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i);
        var gif=window.parseGIF(u8.buffer);
        var frames=window.decompressFrames(gif,true);
        if(!frames||!frames.length){rej(new Error('sin frames'));return;}
        var w=gif.lsd.width,h=gif.lsd.height;
        var gc=document.createElement('canvas');gc.width=w;gc.height=h;
        var gx=gc.getContext('2d');
        var tc=document.createElement('canvas'),tx=tc.getContext('2d');
        var fid=null,result=[],clr=false;
        for(var fi=0;fi<frames.length;fi++){
          var f=frames[fi],d=f.dims;
          if(clr){gx.clearRect(0,0,w,h);clr=false;}
          if(!fid||d.width!==fid.width||d.height!==fid.height){
            tc.width=d.width;tc.height=d.height;
            fid=tx.createImageData(d.width,d.height);
          }
          fid.data.set(f.patch);
          tx.putImageData(fid,0,0);
          gx.drawImage(tc,d.left,d.top);
          result.push({imageData:gx.getImageData(0,0,w,h),delay:f.delay||100});
          if(f.disposalType===2) clr=true;
        }
        res({frames:result,width:w,height:h});
      }catch(e){rej(e);}
    });
  }
  return {decode:decode};
})();
/* ── fin gifuct-js ── */

/* ── ApngDecoder reader ── */
window.ApngDecoder = (function(){
  function decodeFrameArray(dataUrls, delay) {
    if (!dataUrls || !dataUrls.length) return Promise.reject(new Error('sin frames'));
    var results = [], W = 0, H = 0;
    var _delayFor = function(i) { return Array.isArray(delay) ? (delay[i] || 100) : (delay || 100); };
    function loadOne(i) {
      // v42.82: si ninguna imagen se pudo cargar, es un fallo (antes salía un lienzo 0×0 que detenía el lector al pintarlo)
      if (i >= dataUrls.length) return W ? Promise.resolve({frames:results,width:W,height:H}) : Promise.reject(new Error('ningún fotograma legible'));
      return new Promise(function(res) {
        var img = new Image();
        img.onload = function() {
          if (!W) { W=img.naturalWidth; H=img.naturalHeight; }
          var oc=document.createElement('canvas'); oc.width=W; oc.height=H;
          oc.getContext('2d').drawImage(img,0,0);
          results[i]={imageData:oc.getContext('2d').getImageData(0,0,W,H),delay:_delayFor(i)};
          res();
        };
        img.onerror=function(){
          results[i]={imageData:new ImageData(W||1,H||1),delay:_delayFor(i)};
          res();
        };
        img.src=dataUrls[i];
      }).then(function(){return loadOne(i+1);});
    }
    return loadOne(0);
  }
  function decodeApng(dataUrl,delay){
    return new Promise(function(res,rej){
      try{
        var b64=dataUrl.split(',')[1],bin=atob(b64),u8=new Uint8Array(bin.length);
        for(var i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
        var decoded=UPNG.decode(u8.buffer),rgba8=UPNG.toRGBA8(decoded);
        if(!rgba8||!rgba8.length){rej(new Error('UPNG sin frames'));return;}
        var W=decoded.width,H=decoded.height;
        var oc=document.createElement('canvas');oc.width=W;oc.height=H;
        var ox=oc.getContext('2d');
        var frames=rgba8.map(function(buf,fi){
          var imgd=new ImageData(new Uint8ClampedArray(buf),W,H);
          ox.clearRect(0,0,W,H);ox.putImageData(imgd,0,0);
          var fd=(decoded.frames&&decoded.frames[fi]&&decoded.frames[fi].delay)||delay||100;
          return{imageData:ox.getImageData(0,0,W,H),delay:Math.round(fd)};
        });
        res({frames:frames,width:W,height:H});
      }catch(e){rej(e);}
    });
  }
  function decode(input,delay){
    if(Array.isArray(input))return decodeFrameArray(input,delay);
    if(typeof UPNG!=='undefined'){
      return decodeApng(input,delay).catch(function(){return decodeFrameArray([input],delay);});
    }
    return decodeFrameArray([input],delay);
  }
  return{decode:decode,decodeFrameArray:decodeFrameArray,decodeApng:decodeApng};
})();
/* ── fin ApngDecoder reader ── */

/* ── AnimNative (v41.78) — APNG con el decodificador NATIVO del navegador (WebCodecs ImageDecoder) ───────
   Alberto: «sigue siendo extremadamente lento con obras con animaciones en cada hoja». ApngDecoder.decode (UPNG.decode +
   toRGBA8 + un ImageData y un putImageData/getImageData por fotograma) se ejecuta ENTERO en el hilo principal: una animación de
   40 fotogramas de 360×780 lo bloqueaba ≈1 s (≈4 s en un móvil lento, medido con la CPU limitada ×4) y dejaba ≈45 MB de píxeles
   en RAM; con dos animaciones por hoja, cada hoja nueva congelaba la pantalla y la siguiente casi nunca estaba lista a tiempo.
   ImageDecoder decodifica FUERA del hilo principal (≈4,6× más rápido, medido) y entrega cada fotograma como ImageBitmap, que
   se pinta con drawImage (≈50–85× más barato que putImageData). Los píxeles son idénticos a los de UPNG (comparado). Es la
   solución estándar para esto (Chrome/Edge/Android; Safari y Firefox según versión): donde no exista, o si algo falla, el
   lector sigue con UPNG exactamente como antes (ver _plApngLoad).
   NO se decodifican todos los fotogramas de golpe: se abre el decodificador, se obtiene el 0 (para poder dibujar la hoja YA) y
   los demás se van decodificando por delante de la reproducción (hasta AHEAD por delante; si TODA la animación cabe en ALL_MAX
   se conserva entera mientras suena). Una hoja «lista» que no se está viendo solo guarda el fotograma 0, así que la actual, la
   anterior y la siguiente pueden estar en memoria a la vez sin que cada una pese decenas de MB; si una animación deja de pintar
   (hoja que se abandona, parada al final…) se sueltan sus fotogramas decodificados a los IDLE_MS y queda el 0.
   Cada fotograma tiene la misma forma que los de AnimProc —{delay, paint(ctx)}—, así que _animTickOne, _resetPanelAnims y la
   sincronización con trayectorias funcionan sin tocar nada. Si el fotograma pedido aún no ha llegado, el lienzo conserva el
   anterior y se repinta solo al llegar (onLate). */
window.AnimNative = (function(){
  'use strict';
  var ALL_MAX = 24 * 1048576;   // si todos los fotogramas decodificados caben aquí, se conservan mientras la animación suena
  var AHEAD   = 8;              // fotogramas decodificados por delante del que se está pintando (si no caben todos)
  var BEHIND  = 1;              // …y por detrás
  var IDLE_MS = 1500;           // sin pintar nada durante este tiempo ⇒ se sueltan los fotogramas (queda el 0)
  var live = [], sweeper = null, lateFn = null;

  function supported(){
    try { return typeof ImageDecoder === 'function' && typeof ImageDecoder.isTypeSupported === 'function' && typeof createImageBitmap === 'function'; }
    catch (e) { return false; }
  }
  function setLate(fn){ lateFn = fn; }

  function b64Bytes(b64){
    var bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }
  // Bytes de un data URL. fetch() de un data: lo decodifica el propio navegador (sin bucle de JS sobre MB de texto).
  function toBytes(dataUrl){
    if (typeof dataUrl !== 'string' || dataUrl.slice(0, 5) !== 'data:' || dataUrl.indexOf(',') < 0) return Promise.reject(new Error('AnimNative: no es un data URL'));
    var viaAtob = function(){ return b64Bytes(dataUrl.slice(dataUrl.indexOf(',') + 1)); };
    if (typeof fetch !== 'function') return Promise.resolve().then(viaAtob);
    return fetch(dataUrl).then(function(r){ return r.arrayBuffer(); }).then(function(b){ return new Uint8Array(b); }).catch(viaAtob);
  }
  function withTimeout(p, ms, what){
    return new Promise(function(res, rej){
      var t = setTimeout(function(){ rej(new Error('AnimNative: tiempo agotado (' + what + ')')); }, ms);
      p.then(function(v){ clearTimeout(t); res(v); }, function(e){ clearTimeout(t); rej(e); });
    });
  }

  // Lectura de los trozos del PNG: ¿animado?, retardo de cada fotograma (fcTL) en ms y tamaño. Misma regla que UPNG.decode
  // (retardo = num/den, con den 0 ⇒ 100) para que los tiempos sean EXACTAMENTE los de antes.
  function pngInfo(u8){
    if (u8.length < 33 || u8[0] !== 0x89 || u8[1] !== 0x50 || u8[2] !== 0x4E || u8[3] !== 0x47) return null;
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), p = 8, delays = [], animated = false, w = 0, h = 0;
    while (p + 12 <= u8.length) {
      var len = dv.getUint32(p), t = String.fromCharCode(u8[p + 4], u8[p + 5], u8[p + 6], u8[p + 7]);
      if (t === 'IHDR') { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); }
      else if (t === 'acTL') animated = true;
      else if (t === 'fcTL') {
        var num = dv.getUint16(p + 8 + 20), den = dv.getUint16(p + 8 + 22);
        delays.push(Math.round(1000 * num / (den === 0 ? 100 : den)));
      }
      else if (t === 'IEND') break;
      p += 12 + len;
    }
    return { animated: animated, delays: delays, w: w, h: h };
  }

  // ── Secuencia de fotogramas de UNA animación ──
  function Seq(dec, n, w, h, bm0){
    this.dec = dec; this.n = n; this.w = w; this.h = h;
    this.bm = new Array(n); this.bm[0] = bm0;       // ImageBitmap por fotograma; el 0 se conserva siempre
    this.all = n * w * h * 4 <= ALL_MAX;
    this.head = 0;        // último fotograma pedido (la posición de reproducción)
    this.active = false;  // ¿suena? solo entonces se decodifica por delante
    this.last = 0;        // última vez que se pidió un fotograma (para soltarlos si deja de sonar)
    this.dead = false; this.running = false; this.err = null;
    this.ctx = null; this.stall = -1;
    live.push(this);
  }
  Seq.prototype.arm = function(){ if (!sweeper) sweeper = setInterval(sweep, 700); };
  // La animación va a sonar (llegada a su hoja): empezar a decodificar por delante.
  Seq.prototype.activate = function(){
    if (this.dead) return;
    this.active = true; this.last = performance.now(); this.arm(); this.pump();
  };
  Seq.prototype.get = function(i, ctx){
    if (this.dead) return null;
    this.head = i; if (ctx) this.ctx = ctx;
    if (i !== 0 && !this.active) { this.active = true; this.arm(); }   // pedir un fotograma distinto del 0 ES reproducir
    if (this.active) { this.last = performance.now(); this.pump(); }
    return this.bm[i] || null;
  };
  Seq.prototype.nextWanted = function(){
    if (!this.active || this.dead || this.err) return -1;
    var span = this.all ? this.n : Math.min(this.n, AHEAD + 1);
    for (var k = 0; k < span; k++) { var j = (this.head + k) % this.n; if (!this.bm[j]) return j; }
    return -1;
  };
  Seq.prototype.pump = function(){ if (!this.running && this.nextWanted() >= 0) this.run(); };
  Seq.prototype.run = async function(){
    this.running = true;
    try {
      for (;;) {
        var i = this.nextWanted();
        if (i < 0) break;
        var r = await this.dec.decode({ frameIndex: i }), bmp = null;
        try { bmp = await createImageBitmap(r.image); } finally { try { r.image.close(); } catch (e) {} }
        if (this.dead || !this.active) { bmp.close(); break; }
        if (this.bm[i]) bmp.close(); else this.bm[i] = bmp;
        if (!this.all) this.trim();
        if (this.stall === i && i === this.head && this.ctx && this.bm[i]) {   // se esperaba justo este: pintarlo ya
          this.stall = -1;
          paintBitmap(this.ctx, this, this.bm[i]);
          if (lateFn) { try { lateFn(); } catch (e) {} }
        }
      }
    } catch (e) {
      if (!this.dead) { this.err = e; try { console.warn('AnimNative:', e); } catch (_) {} }
    } finally { this.running = false; }
  };
  // Suelta los decodificados que quedan fuera de [head-BEHIND, head+AHEAD] (el 0 nunca).
  Seq.prototype.trim = function(){
    var n = this.n, h = this.head;
    for (var j = 1; j < n; j++) {
      var b = this.bm[j]; if (!b) continue;
      var fwd = (j - h + n) % n;
      if (fwd > AHEAD && fwd < n - BEHIND) { try { b.close(); } catch (e) {} this.bm[j] = undefined; }
    }
  };
  // Deja de sonar: solo queda el fotograma 0.
  Seq.prototype.release = function(){
    this.active = false; this.head = 0; this.stall = -1;
    for (var j = 1; j < this.n; j++) { var b = this.bm[j]; if (b) { try { b.close(); } catch (e) {} this.bm[j] = undefined; } }
  };
  Seq.prototype.dispose = function(){
    if (this.dead) return;
    this.dead = true;
    for (var j = 0; j < this.bm.length; j++) { var b = this.bm[j]; if (b) { try { b.close(); } catch (e) {} } }
    this.bm = []; this.ctx = null;
    try { this.dec.close(); } catch (e) {}
    var k = live.indexOf(this); if (k >= 0) live.splice(k, 1);
  };
  // Cuántos fotogramas decodificados conserva ahora (diagnóstico y pruebas).
  Seq.prototype.held = function(){ var c = 0; for (var j = 0; j < this.bm.length; j++) if (this.bm[j]) c++; return c; };

  function sweep(){
    var now = performance.now(), any = false;
    for (var k = 0; k < live.length; k++) {
      var s = live[k];
      if (s.active && now - s.last > IDLE_MS) s.release();
      if (s.active) any = true;
    }
    if (!any && sweeper) { clearInterval(sweeper); sweeper = null; }
  }

  function paintBitmap(ctx, q, b){
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, q.w, q.h);
    ctx.drawImage(b, 0, 0);
  }

  // Fotograma: misma forma que los de AnimProc (delay + paint). «imageData» solo existe por compatibilidad.
  function NFrame(q, i, delay){ this._q = q; this.i = i; this.delay = delay; }
  NFrame.prototype.paint = function(ctx){
    var q = this._q, b = q.get(this.i, ctx);
    if (b) { q.stall = -1; paintBitmap(ctx, q, b); }
    else q.stall = this.i;   // aún no ha llegado: el lienzo conserva el anterior y Seq.run lo pinta al llegar
  };
  Object.defineProperty(NFrame.prototype, 'width',  { get: function(){ return this._q.w; } });
  Object.defineProperty(NFrame.prototype, 'height', { get: function(){ return this._q.h; } });
  // Lo que pesa de forma permanente (solo el 0: el resto es transitorio) — ver _plWeigh.
  Object.defineProperty(NFrame.prototype, 'bytes',  { get: function(){ return this.i === 0 ? this._q.w * this._q.h * 4 : 0; } });
  Object.defineProperty(NFrame.prototype, 'imageData', { get: function(){
    var q = this._q, c = document.createElement('canvas'); c.width = q.w; c.height = q.h;
    var x = c.getContext('2d', { willReadFrequently: true }), b = q.bm[this.i] || q.bm[0];
    if (b) x.drawImage(b, 0, 0);
    return x.getImageData(0, 0, q.w, q.h);
  } });

  // Abre un APNG (data URL). Devuelve la misma forma que ApngDecoder.decode —{frames, width, height}— más «seq».
  // Rechaza (y el lector recurre a UPNG) si no es un APNG animado, si el navegador no lo admite o si algo falla.
  async function open(dataUrl, delay){
    var u8 = await toBytes(dataUrl);
    var info = pngInfo(u8);
    if (!info || !info.animated || info.delays.length < 2) throw new Error('AnimNative: no es un APNG animado');
    if (!(await ImageDecoder.isTypeSupported('image/png'))) throw new Error('AnimNative: image/png no admitido');
    var dec = new ImageDecoder({ data: u8, type: 'image/png' });
    try {
      var n = info.delays.length;
      await withTimeout(dec.tracks.ready, 8000, 'pistas');
      var tr = dec.tracks.selectedTrack;
      if (!tr || tr.frameCount !== n) {
        await withTimeout(dec.completed, 8000, 'completo');
        tr = dec.tracks.selectedTrack;
        if (!tr || tr.frameCount !== n) throw new Error('AnimNative: fotogramas ' + (tr && tr.frameCount) + ' ≠ ' + n);
      }
      var r0 = await withTimeout(dec.decode({ frameIndex: 0 }), 8000, 'fotograma 0'), bm0 = null;
      try { bm0 = await createImageBitmap(r0.image); } finally { try { r0.image.close(); } catch (e) {} }
      var q = new Seq(dec, n, bm0.width, bm0.height, bm0), frames = [];
      for (var i = 0; i < n; i++) frames.push(new NFrame(q, i, Math.round(info.delays[i] || delay || 100)));
      return { frames: frames, width: q.w, height: q.h, seq: q };
    } catch (e) {
      try { dec.close(); } catch (_) {}
      throw e;
    }
  }

  return { supported: supported, open: open, setLate: setLate, pngInfo: pngInfo, stats: function(){ return { live: live.length }; } };
})();
/* ── fin AnimNative ── */

/* ── AnimProc — animaciones «por instrucciones» (v41.64) ──────────────────────────────────────────────
   Una animación del editor de animaciones es: N objetos (cada uno un bitmap, UNA sola vez) y, por objeto y
   fotograma, una transformación {x, y, width, height, rotation, opacity, defocus?, _interp?, _blur?} (o null = ese objeto
   no existe en ese fotograma). Eso es justo lo que ya se guardaba para poder reeditarla (_gcpLayersData +
   _gcpFramesData, ≈2 KB de transformaciones). Además se guardaba UN PNG por fotograma ya pintado (IndexedDB
   ×2, APNG en la nube y ≈18 MB decodificados en RAM): una interpolación de 20 fotogramas pesaba 20 imágenes
   completas aunque solo cambiara una transformación.
   Ahora el fotograma se PINTA al reproducir a partir de las instrucciones (la misma técnica de las
   trayectorias, que solo guardan el trazado). Misma firma de salida que ApngDecoder.decode —
   {frames:[{delay, imageData, paint}], width, height}— para que el resto de la reproducción no cambie:
   «imageData» es perezoso (se pinta al pedirlo) y «paint(ctx)» pinta directamente en el canvas de destino.
   Geometría (g = _gcpProcGeo, fijada al guardar y nunca tocada después): pw/ph = píxeles de la página con los
   que se compuso la animación y ox/oy = esquina superior izquierda del recorte, en esos píxeles, relativa a la
   página. El recorte mide _gcpRasterW × _gcpRasterH px. Es EXACTAMENTE la transformación con la que se
   horneaban los fotogramas (ImageLayer.draw sobre el lienzo de trabajo) → mismo resultado.
   COPIA IDÉNTICA en reader/reader.js (entre estos mismos marcadores): mantenerlas sincronizadas. */
window.AnimProc = (function(){
  'use strict';
  var LRU_MAX = 3;      // fotogramas pedidos como ImageData que se conservan (el resto se vuelve a pintar)
  var DEG = Math.PI / 180;

  // ¿La capa (viva o serializada) lleva instrucciones suficientes para pintarse sin fotogramas?
  function isProc(l){
    if (!l || !l._gcpProc) return false;
    var g = l._gcpProcGeo;
    return !!(Array.isArray(l._gcpLayersData) && l._gcpLayersData.length &&
              Array.isArray(l._gcpFramesData) &&
              g && g.pw > 0 && g.ph > 0 &&
              l._gcpRasterW > 0 && l._gcpRasterH > 0);
  }

  // Nº de fotogramas = el de la fila (objeto) más larga; mínimo 1.
  function totalFrames(framesData){
    var n = 0;
    for (var i = 0; i < framesData.length; i++) {
      var a = framesData[i];
      if (a && a.length > n) n = a.length;
    }
    return n || 1;
  }

  // Transformación del objeto en el fotograma i; null = no se pinta. Mismas reglas que _gcpApplyFrame.
  function snapAt(o, i){
    var fr = o.frames;
    if (!fr) return o.base;                 // sin fotogramas propios: siempre visible, con su transformación guardada
    if (i >= fr.length) return null;
    var s = fr[i];
    if (!s || s.visible === false) return null;
    return s;
  }

  // v42.56 — CACHÉ DEL DESENFOQUE POR OBJETO (js/defocus.js). Cada fotograma pintado volvía a desenfocar cada objeto con desenfoque
  // (medido: 8 ms por fotograma en un PC, 35 ms con la CPU ÷4 y 130 ms con un recorte grande: el filtro cuesta según el área del lienzo
  // de la animación, no según el radio), así que una animación con desenfoque —sobre todo si cambia de un fotograma a otro— frenaba
  // la reproducción. Ahora el objeto desenfocado se guarda como bitmap (a menor resolución, con tope de memoria) y se reutiliza mientras
  // no cambien su tamaño ni su desenfoque: posición, giro y opacidad se aplican al pintarlo (cache.neutral = sin opacidad). Con
  // S.warm() el lector lo precalcula TODO al cargar la hoja, antes de que se vea. Caja del objeto: rectángulo girado, más 2 px.
  // v42.57: la caja del objeto (rectángulo girado + 2 px) sale aparte: la usan el plan de la caché, el recorte a lo visible y el precalentado.
  function dfBox(S, s, w, h){
    var x = (s.x || 0) * S.pw - S.ox, y = (s.y || 0) * S.ph - S.oy, rot = s.rotation || 0;
    var th = rot * DEG, ca = Math.abs(Math.cos(th)), sa = Math.abs(Math.sin(th));
    var ex = (Math.abs(w) * ca + Math.abs(h) * sa) / 2 + 2, ey = (Math.abs(w) * sa + Math.abs(h) * ca) / 2 + 2;
    return { x: x - ex, y: y - ey, w: 2 * ex, h: 2 * ey };
  }
  function dfPlan(S, o, s, w, h, mul){
    var x = (s.x || 0) * S.pw - S.ox, y = (s.y || 0) * S.ph - S.oy, rot = s.rotation || 0;
    return {
      bounds: dfBox(S, s, w, h),
      cache: {
        key: o, group: S.group || null, src: o.img, sig: 'ap|' + w.toFixed(2) + 'x' + h.toFixed(2),
        alpha: (s.opacity == null ? 1 : s.opacity) * mul, x: x, y: y, rot: rot,
        neutral: function(c){
          c.save();
          c.globalCompositeOperation = 'source-over';
          c.translate(x, y);
          c.rotate(rot * DEG);
          c.drawImage(o.img, -w / 2, -h / 2, w, h);
          c.restore();
        }
      }
    };
  }

  // Pinta el objeto con la transformación s (opacidad × mul) — ImageLayer.draw sobre el recorte.
  // v42.51: s.defocus (0-100, ausente = nítido) desenfoca el objeto con el módulo común CxDefocus (js/defocus.js); los fantasmas del
  // rastro de movimiento no llevan (s sin defocus → nítidos).
  function drawObj(ctx, S, o, s, mul){
    var w = (s.width || 0) * S.pw, h = (s.height || 0) * S.ph;
    var go = function(c){
      c.save();
      c.globalAlpha = (s.opacity == null ? 1 : s.opacity) * mul;
      c.globalCompositeOperation = o.blend || 'source-over';
      c.translate((s.x || 0) * S.pw - S.ox, (s.y || 0) * S.ph - S.oy);
      c.rotate((s.rotation || 0) * DEG);
      c.drawImage(o.img, -w / 2, -h / 2, w, h);
      c.restore();
    };
    if (s.defocus > 0 && window.CxDefocus) {
      var pl = window.CxDefocus.warm ? dfPlan(S, o, s, w, h, mul) : null;      // módulo con caché (v42.56)
      // v42.57: cull = «solo lo que se ve»: un objeto cuyo desenfoque cae fuera del lienzo de la animación no se desenfoca ni se pinta (js/defocus.js)
      return window.CxDefocus.run(ctx, s.defocus, go, { blend: o.blend || null, bounds: pl && pl.bounds, cache: pl && pl.cache, cull: true });
    }
    go(ctx);
  }

  // Pinta el fotograma i entero en ctx (que debe medir S.w × S.h).
  function paint(S, i, ctx){
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, S.w, S.h);
    for (var k = 0; k < S.objs.length; k++) {
      var o = S.objs[k];
      if (o.hidden || !o.img) continue;
      var s = snapAt(o, i);
      if (!s) continue;
      var fr = o.frames;
      // Desenfoque de movimiento por acumulación: mismo algoritmo que _gcpSaveToLib/_gcpRedraw (rastro de un
      // fotograma, desde i-1 hasta i, con la velocidad medida en píxeles de página).
      if (fr && i > 0 && fr[i]) {
        var show = false;
        if (fr[i]._blur) show = true;
        else if (!fr[i]._interp) show = !!(fr[i - 1] && fr[i - 1]._interp && fr[i - 1]._blur);
        var far = show ? fr[i - 1] : null;
        if (far) {
          var dist = Math.hypot((s.x - far.x) * S.pw, (s.y - far.y) * S.ph);
          var vel = Math.max(0, Math.min(1, (dist - 3) / 60));
          if (vel > 0.01) {
            var M = Math.round(6 + vel * 8), tot = 0.12 + vel * 0.28, wSum = M * (M + 1) / 2;
            var fw = far.width || s.width, fh = far.height || s.height;
            var fz = far.rotation || 0, sz = s.rotation || 0;
            var fo = far.opacity == null ? 1 : far.opacity, so = s.opacity == null ? 1 : s.opacity;
            for (var si = 0; si < M; si++) {
              var t = si / M;
              drawObj(ctx, S, o, {
                x:        far.x + t * (s.x - far.x),
                y:        far.y + t * (s.y - far.y),
                width:    fw + t * (s.width  - fw),
                height:   fh + t * (s.height - fh),
                rotation: fz + t * (sz - fz),
                opacity:  fo + t * (so - fo)
              }, Math.max(0.004, tot * (si + 1) / wSum));
            }
          }
        }
      }
      drawObj(ctx, S, o, s, 1);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // Fuente de fotogramas de una animación: objetos ya decodificados + su geometría.
  function Source(g, rw, rh, objs, total){
    this.pw = g.pw; this.ph = g.ph; this.ox = g.ox || 0; this.oy = g.oy || 0;
    this.w = rw; this.h = rh; this.objs = objs; this.total = total;
    this._lru = []; this._sc = null; this._sx = null;
  }
  Source.prototype.paint = function(i, ctx){ paint(this, i, ctx); };
  // ¿Algún objeto lleva desenfoque (el suyo base o el de algún fotograma)? Se calcula una vez.
  Source.prototype.hasDf = function(){
    if (this._hasDf != null) return this._hasDf;
    var yes = false;
    for (var k = 0; k < this.objs.length && !yes; k++) {
      var o = this.objs[k];
      if (o.base && o.base.defocus > 0) yes = true;
      else if (o.frames) for (var i = 0; i < o.frames.length; i++) { if (o.frames[i] && o.frames[i].defocus > 0) { yes = true; break; } }
    }
    return (this._hasDf = yes);
  };
  // Precalentado (v42.56): prepara en la caché de js/defocus.js el desenfoque de los objetos de los fotogramas [i0, i1) SIN pintar nada
  // (los objetos nítidos se saltan). Devuelve cuántas veces ha pedido uno (los que ya estaban cuestan una búsqueda).
  Source.prototype.warm = function(i0, i1){
    var D = window.CxDefocus, n = 0, S = this;
    if (!D || !D.warm || !this.hasDf()) return 0;
    var ctx = D.warmCtx(this.w, this.h, 1, 1);
    D.warm(function(){
      for (var i = i0; i < i1 && i < S.total; i++) {
        for (var k = 0; k < S.objs.length; k++) {
          var o = S.objs[k];
          if (o.hidden || !o.img) continue;
          var s = snapAt(o, i);
          if (!s || !(s.defocus > 0)) continue;
          // v42.57: un objeto que en ese fotograma está del todo fuera del lienzo de la animación (con el margen del desenfoque) no se ve: su
          // bitmap no hace falta. Si otro fotograma con el mismo tamaño y desenfoque sí lo ve, ese lo prepara (la entrada no depende de la posición).
          if (D.visible && !D.visible(ctx, s.defocus, dfBox(S, s, (s.width || 0) * S.pw, (s.height || 0) * S.ph))) continue;
          drawObj(ctx, S, o, s, 1); n++;
        }
      }
    });
    return n;
  };
  // Fotograma como ImageData (para quien lo pida): se pinta en un lienzo propio; se recuerdan los últimos LRU_MAX.
  Source.prototype.imageData = function(i){
    var L = this._lru;
    for (var j = 0; j < L.length; j++) {
      if (L[j].i === i) { var e = L.splice(j, 1)[0]; L.unshift(e); return e.d; }
    }
    if (!this._sc) {
      this._sc = document.createElement('canvas');
      this._sc.width = this.w; this._sc.height = this.h;
      this._sx = this._sc.getContext('2d', { willReadFrequently: true });
    }
    paint(this, i, this._sx);
    var d = this._sx.getImageData(0, 0, this.w, this.h);
    L.unshift({ i: i, d: d });
    if (L.length > LRU_MAX) L.pop();
    return d;
  };

  function VFrame(S, i, delay){ this._s = S; this.i = i; this.delay = delay; }
  Object.defineProperty(VFrame.prototype, 'imageData', { get: function(){ return this._s.imageData(this.i); } });
  // Tamaño del fotograma sin pintarlo (quien solo necesita las dimensiones no debe forzar un imageData).
  Object.defineProperty(VFrame.prototype, 'width',  { get: function(){ return this._s.w; } });
  Object.defineProperty(VFrame.prototype, 'height', { get: function(){ return this._s.h; } });
  VFrame.prototype.paint = function(ctx){ this._s.paint(this.i, ctx); };

  function loadImg(src){
    return new Promise(function(res){
      var im = new Image();
      im.onload  = function(){ if (im.decode) im.decode().then(function(){ res(im); }, function(){ res(im); }); else res(im); };
      im.onerror = function(){ res(null); };
      im.src = src;
    });
  }

  // Prepara la animación: decodifica cada objeto UNA vez y devuelve la misma forma que ApngDecoder.decode.
  // delay: número (uniforme) o array (uno por fotograma: las pausas de la Matriz).
  function load(l, delay){
    if (!isProc(l)) return Promise.reject(new Error('AnimProc: sin instrucciones'));
    var datas = l._gcpLayersData, fdata = l._gcpFramesData, cache = {};
    var jobs = datas.map(function(ld, k){
      if (!ld || ld.type !== 'image' || typeof ld.src !== 'string' || !ld.src) return Promise.reject(new Error('AnimProc: objeto no admitido'));
      var p = cache[ld.src] || (cache[ld.src] = loadImg(ld.src));   // objetos duplicados comparten bitmap
      return p.then(function(img){
        if (!img) throw new Error('AnimProc: imagen ilegible');
        var fr = fdata[k];
        return {
          img: img, hidden: !!ld.hidden, blend: ld._blendMode || null,
          // copia de las transformaciones (≈ unos KB): la animación ya preparada no depende de que los datos de la capa
          // se muten después (reedición, duplicado…)
          frames: (fr && fr.length) ? fr.map(function(s){ return s ? Object.assign({}, s) : s; }) : null,
          base: { x: ld.x, y: ld.y, width: ld.width, height: ld.height, rotation: ld.rotation || 0, opacity: ld.opacity == null ? 1 : ld.opacity, defocus: ld.defocus > 0 ? ld.defocus : 0 }
        };
      });
    });
    return Promise.all(jobs).then(function(objs){
      var total = totalFrames(fdata);
      var S = new Source(l._gcpProcGeo, l._gcpRasterW, l._gcpRasterH, objs, total);
      var frames = [];
      for (var i = 0; i < total; i++) frames.push(new VFrame(S, i, Array.isArray(delay) ? (delay[i] || 100) : (delay || 100)));
      return { frames: frames, width: S.w, height: S.h, proc: S };
    });
  }

  // Pinta el fotograma f en el canvas de destino: directo si es por instrucciones, putImageData si es de un APNG/GIF.
  function blit(f, canvas){
    if (!f || !canvas) return;
    var ctx = canvas.getContext('2d');
    if (typeof f.paint === 'function') f.paint(ctx);
    else ctx.putImageData(f.imageData, 0, 0);
  }

  // Hornea todos los fotogramas a PNG (dataURL). Solo para lo que necesita fotogramas sueltos de verdad
  // (animaciones dentro de un flujo de texto…): el resto reproduce por instrucciones.
  function bakePng(l, delay){
    return load(l, delay).then(function(r){
      var c = document.createElement('canvas'); c.width = r.width; c.height = r.height;
      var ctx = c.getContext('2d');
      return r.frames.map(function(f){ f.paint(ctx); return c.toDataURL('image/png'); });
    });
  }

  return { isProc: isProc, totalFrames: totalFrames, load: load, blit: blit, bakePng: bakePng };
})();
/* ── fin AnimProc ── */

const SUPABASE_URL = 'https://qqgsbyylaugsagbxsetc.supabase.co';
const SUPABASE_KEY = 'sb_publishable_1bB9Y8TtvFjhP49kwLpZmA_nTVsE2Hd';

// Dimensiones del canvas — IDÉNTICAS al editor para render 1:1
// El escalado para ocupar la pantalla lo hace CSS (canvas.style.width/height)
const ED_PAGE_W = 360;
const ED_PAGE_H = 780;
// El workspace del editor es 7.5×ancho × 3×alto del panel vertical
// v41.02 — ancho ampliado +50% (era ED_PAGE_W*5=1800); debe coincidir siempre
// con ED_CANVAS_W de js/editor.js (misma cifra, definida por separado porque
// reader/reader.js es una implementación paralela — ver codebase-invariants).
const ED_CANVAS_W = ED_PAGE_W * 7.5; // 2700 - workspace completo
const ED_CANVAS_H = ED_PAGE_H * 3;   // 2340 - workspace completo, sin cambios
// Referencia de tamaño para la cola de viñetas "thought" SIN bitmap horneado
// (obras antiguas sin renderDataUrl — ver el fallback vectorial en _drawBubble
// más abajo). Antes de v41.02 esta referencia SE CALCULABA como
// Math.min(ED_CANVAS_W, ED_CANVAS_H) y por pura coincidencia daba 1800 (el
// mínimo lo marcaba el ancho). Al ampliar el ancho, ese mínimo pasaría a
// marcarlo el alto (2340) y la cola de viñetas antiguas se vería un 30% más
// grande de un día para otro sin que la obra haya cambiado. Se congela aquí a
// su valor histórico — NO recalcular a partir de ED_CANVAS_W/ED_CANVAS_H.
const ED_TAIL_LEGACY_REF = 1800;

// ── DETECCIÓN "TELÉFONO MÓVIL" Y TOPE DE ESCALA EN TABLET/PC ─────────────
// Antes existía aquí también una rotación automática de hoja en teléfono
// (feature completa, construida a lo largo de v40.63–v41.28) que Alberto
// pidió revertir por completo el 2026-09-30: "las animaciones de giro
// están dando muchos problemas y no mejora la experiencia, la empeora" —
// volver a como funcionaba en v41.14. Ver memoria del proyecto
// (codebase-invariants.md) antes de replantear cualquier rotación de hoja:
// ya se intentó, con bastante trabajo detrás, y se descartó explícitamente
// tras probarla en dispositivo real — no es una vía a reabrir sin más.
//
// De esa función SÍ se conserva (pedido explícito, misma fecha) el tope de
// escala en tablet/PC de más abajo, que es independiente de la rotación:
//
// IS_MOBILE_PHONE — NUNCA uses capacidad táctil como proxy de "esto es un
// móvil": un iPad o un Android en modo tablet son igual de táctiles que un
// teléfono, y un portátil con pantalla táctil también daría
// maxTouchPoints>0 (ya hay un bug documentado en este mismo proyecto por
// esa confusión — ver js/editor.js). Solución estándar de la industria,
// sin una única señal 100% fiable (ni Client Hints cubre Safari/iPadOS):
//  1. Client Hints (navigator.userAgentData.mobile), cuando el navegador lo
//     soporta (Chromium/Android): la propia plataforma dice si es "móvil".
//  2. iPad: se anuncia como "Macintosh" desde iPadOS 13 — un Mac real nunca
//     tiene pantalla táctil (maxTouchPoints>1); un iPad, sí.
//  3. iPhone/iPod: token explícito en el userAgent.
//  4. Android: el token "Mobile" indica teléfono; su ausencia, tablet.
//  5. Cualquier otra cosa (Windows, Linux, ChromeOS, Mac de escritorio) no
//     es teléfono.
// Ante cualquier duda o error: false (mismo comportamiento que sin esta
// función, que es "no es teléfono").
const IS_MOBILE_PHONE = (() => {
  try {
    if (navigator.userAgentData && typeof navigator.userAgentData.mobile === 'boolean') {
      return navigator.userAgentData.mobile;
    }
    const ua = navigator.userAgent || '';
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return false; // iPad
    if (/iPhone|iPod/.test(ua)) return true;
    if (/Android/.test(ua)) return /Mobile/.test(ua);
    return false;
  } catch (_) {
    return false;
  }
})();

// Tope de escala SOLO en tablet/PC (nunca en teléfono): sin él, una hoja
// horizontal (780×360) se auto-escala para llenar el máximo de viewport
// posible igual que una vertical (360×780), y al tener proporciones
// distintas acaba viéndose con más "zoom" que ella — nada fiel, porque en
// teléfono ambas llenan la pantalla por igual. Se topa la escala de
// cualquier hoja a la que tendría una hoja VERTICAL canónica
// (ED_PAGE_W×ED_PAGE_H) en ese mismo viewport: para una vertical no cambia
// nada (ya es esa escala); para una horizontal, la iguala a las verticales
// dejando espacio sobrante en vez de invadir más pantalla que ellas — salvo
// que ese tope desborde su propio viewport (p.ej. tablet en vertical, hoja
// horizontal más ancha que el viewport), en cuyo caso se queda con su
// propio tope de siempre, que por construcción nunca desborda.
function _capScaleTabletPC(scale, vw, vh) {
  if (IS_MOBILE_PHONE) return scale;
  const refScale = Math.min(vw / ED_PAGE_W, vh / ED_PAGE_H);
  return Math.min(scale, refScale);
}

// ── ESTADO ──────────────────────────────────────────────────
// Imagen del logo — se precarga completamente (_plPreloadBrand) antes de abrir el lector, o sea antes de mostrar créditos
let _logoImg = null;
// Icono estático (sin animar) — misma hoja de créditos, junto al logo
let _iconImg = null;
// Caché de imágenes insertadas en el flujo de texto (hoja de texto paginada,
// ver richLines/_tdInsertImage/_tdInsertFromBib en editor-textdoc.js) —
// misma idea que _tdImgCache en editor.js: caché GLOBAL por src (data URL),
// porque el mismo objeto de biblioteca puede insertarse varias veces en un
// mismo documento. A diferencia de editor.js (carga perezosa + redibujado al
// cargar), aquí se precarga entera al preparar cada hoja (_plDecode, hoja a hoja
// desde v41.52) antes de que la hoja pase a «lista» y se dibuje, igual que el
// resto de imágenes de capas — así _drawRichTextLines() nunca dibuja a medias
// ni necesita su propio bucle de redibujado.
const _tdImgCache = Object.create(null);

const RS = {
  panels:       [],   // [{id, orientation, text_mode, data_url, texts:[]}]
  images:       [],   // Image objects precargados
  idx:          0,    // panel actual
  textStep:     0,    // bocadillo visible (sequential)
  fadeAlpha:    0,    // alpha bocadillo anterior
  fadeRaf:      null,
  canvas:       null,
  ctx:          null,
  ctrlTimer:    null,
  ac:           null,
  keyHandler:   null,
  resizeFn:     null,
  navMode:      'fixed', // 'fixed' | 'horizontal' | 'vertical'
};

// ── ZOOM DEL CONTENIDO (pedido explícito de Alberto) ───────────────────────
// Amplía visualmente la hoja actual sin volver a renderizarla a mayor
// resolución — igual que el pinch-zoom nativo del navegador haría con una
// imagen: se aplica un transform CSS (translate + scale) sobre el <canvas>
// activo. Android: pellizco con dos dedos + arrastre de un dedo cuando ya
// hay zoom. PC: Ctrl+rueda hacia el cursor, igual que edZoomAt() en el
// editor — misma fórmula, adaptada de "cámara de todo el lienzo" a
// "transform de un elemento".
//
// Nunca debe impedir pasar de hoja: los taps en los bordes/botones siguen
// resolviéndose exactamente igual que siempre (ver _rGoToPanel/advance/
// goBack, sin tocar), y un arrastre de un dedo solo se interpreta como
// paneo cuando YA hay zoom aplicado — si no, sigue siendo un swipe de
// navegación como hasta ahora. El retardo de 120ms antes de "armar" el
// paneo en vivo es el mismo criterio que usa el editor (ver edPinchStart/
// _edMpTouchTimer) para no reaccionar al primer dedo hasta estar razonablemente
// seguros de que no va a llegar un segundo (pellizco).
//
// Nunca persiste entre hojas: RZ se resetea siempre que cambia la hoja
// visible (modo fixed: dentro de _resizeCanvas, que TODA navegación llama
// antes de redibujar; modo scroll: en el detector de scroll, al abandonar
// el canvas anterior) — así la hoja siguiente nunca aparece ya ampliada, y
// si se vuelve a visitar una hoja ya vista aparece de nuevo a tamaño normal.
const RZ = { scale: 1, tx: 0, ty: 0, MIN: 1, MAX: 4 };
const RZ_TOUCH_DELAY_MS = 120; // mismo retardo que usa el editor para pinch vs dibujo

function _rzApply(canvas) {
  if (!canvas) return;
  canvas.style.transform = (RZ.scale === 1 && RZ.tx === 0 && RZ.ty === 0)
    ? ''
    : `translate(${RZ.tx}px, ${RZ.ty}px) scale(${RZ.scale})`;
}

function _rzReset(canvas) {
  RZ.scale = 1; RZ.tx = 0; RZ.ty = 0;
  if (canvas) canvas.style.transform = '';
}

// Recuadro ORIGINAL (sin el transform actual) del canvas, en coordenadas de
// pantalla — se obtiene invirtiendo el transform que nosotros mismos hemos
// aplicado. Válido sea cual sea la estructura del DOM (fixed o scroll),
// porque no depende de offsetParent ni de ningún otro supuesto de layout.
function _rzOrigRect(canvas) {
  if (!canvas) return { left: 0, top: 0, width: 0, height: 0 };
  const r = canvas.getBoundingClientRect();
  return {
    left:   r.left - RZ.tx,
    top:    r.top  - RZ.ty,
    width:  r.width  / RZ.scale,
    height: r.height / RZ.scale,
  };
}

// Limita tx/ty para que el canvas ampliado siga cubriendo por completo su
// propio recuadro original — igual que cualquier visor de imágenes: nunca
// se puede arrastrar tan lejos que aparezca hueco vacío donde debería
// seguir habiendo contenido.
function _rzClamp(orig) {
  const minTx = orig.width  * (1 - RZ.scale);
  const minTy = orig.height * (1 - RZ.scale);
  RZ.tx = Math.min(0, Math.max(minTx, RZ.tx));
  RZ.ty = Math.min(0, Math.max(minTy, RZ.ty));
}

// Zoom manteniendo fijo el punto de pantalla (clientX,clientY) — misma
// fórmula que edZoomAt() en el editor, adaptada al recuadro ORIGINAL del
// canvas (que puede no empezar en 0,0 de la ventana, a diferencia del
// lienzo del editor).
function _rzZoomAt(canvas, clientX, clientY, factor) {
  const orig = _rzOrigRect(canvas);
  const sx = clientX - orig.left, sy = clientY - orig.top;
  const newScale = Math.min(RZ.MAX, Math.max(RZ.MIN, RZ.scale * factor));
  const fReal = newScale / RZ.scale;
  RZ.tx = sx - (sx - RZ.tx) * fReal;
  RZ.ty = sy - (sy - RZ.ty) * fReal;
  RZ.scale = newScale;
  if (RZ.scale === RZ.MIN) { RZ.tx = 0; RZ.ty = 0; } // exactamente en 1x: nunca queda deriva residual
  _rzClamp(orig);
  _rzApply(canvas);
}

// ── Pellizco de 2 dedos — estado compartido por los dos modos (fixed/scroll) ──
let _rzPinch = null; // { canvas, dist0, ctr0:{x,y}, scale0, tx0, ty0, orig }
function _rzPinchDist(touches) {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}
function _rzPinchCenter(touches) {
  return { x: (touches[0].clientX + touches[1].clientX) / 2, y: (touches[0].clientY + touches[1].clientY) / 2 };
}
function _rzPinchStart(canvas, touches) {
  if (!canvas) { _rzPinch = null; return; }
  _rzPinch = {
    canvas,
    dist0:  Math.max(1, _rzPinchDist(touches)),
    ctr0:   _rzPinchCenter(touches),
    scale0: RZ.scale, tx0: RZ.tx, ty0: RZ.ty,
    orig:   _rzOrigRect(canvas),
  };
}
function _rzPinchMove(touches) {
  if (!_rzPinch) return;
  const p = _rzPinch;
  const ratio = _rzPinchDist(touches) / p.dist0;
  const ctr   = _rzPinchCenter(touches);
  const newScale = Math.min(RZ.MAX, Math.max(RZ.MIN, p.scale0 * ratio));
  const sx0 = p.ctr0.x - p.orig.left, sy0 = p.ctr0.y - p.orig.top;
  RZ.tx = (ctr.x - p.orig.left) - newScale * (sx0 - p.tx0) / p.scale0;
  RZ.ty = (ctr.y - p.orig.top)  - newScale * (sy0 - p.ty0) / p.scale0;
  RZ.scale = newScale;
  _rzClamp(p.orig);
  _rzApply(p.canvas);
}
function _rzPinchEnd() { _rzPinch = null; }

// ── Ctrl+rueda (PC) — estándar del resto de la web, hacia el cursor ──────
function _rzWheelZoom(e, canvas) {
  if (!canvas) return false;
  if (!(e.ctrlKey || e.metaKey)) return false;
  e.preventDefault();
  const factor = e.deltaY > 0 ? 1 / 1.15 : 1.15;
  _rzZoomAt(canvas, e.clientX, e.clientY, factor);
  return true;
}

// ── GIRO NATIVO DE LA PANTALLA SEGÚN LA HOJA (solo teléfono) — v42.09 · v42.10 ──────
// Pedido de Alberto (2026-10-23): en un TELÉFONO (nunca PC ni tablet), cada vez que se ACCEDE a una hoja
// —avanzando, retrocediendo, por un botón/enlace «ir a hoja», con la barra de hojas o desplazando— el
// lector comprueba la orientación de la hoja y, si no coincide con la de la pantalla, pide al sistema el giro
// NATIVO de Android «como si el usuario hubiera girado el dispositivo»; el usuario gira entonces el aparato.
//
// Por qué esto NO repite el intento anterior (RR-block, v40.63–v41.28, revertido el 2026-09-30 por Alberto: giraba
// DOS veces —el giro programado más el nativo— y cada giro sacaba de pantalla completa): aquí NO se gira ni se
// anima NADA por código. El lector no toca la geometría de la hoja: solo pide el bloqueo y, cuando el sistema
// cambia el tamaño de la ventana, los manejadores de resize de siempre (RS.resizeFn) vuelven a encajar la hoja,
// exactamente igual que cuando el usuario gira el teléfono con la mano. Un solo giro, el del sistema.
//
// v42.10 — la lógica vive ahora en js/orient-lock.js (OrientLock), COMPARTIDA con el visor interno del editor; aquí solo
// se enlazan los ganchos propios del lector. Allí están las reglas del navegador investigadas (Chrome solo concede el
// bloqueo en pantalla completa o app instalada; un deslizamiento no es un gesto de usuario…) y las dos novedades de la
// 42.10: (1) fuera de pantalla completa, entrada AUTOMÁTICA en ella con el toque del usuario cuando hace falta girar
// (?autofs=0 la desactiva); (2) las animaciones y trayectorias de la hoja NO arrancan hasta que el acelerómetro indica que
// el usuario ha girado el teléfono (sin eso empezaban «giradas», de lado): _readerGifTick no avanza nada mientras
// _RO.hold sea true y, al soltarse la espera, _resetPanelAnims las arranca desde el principio.
// Registro de lo ocurrido en el informe del modo ?diag=1. Interruptor de emergencia: ?giro=0 (queda guardado), ?giro=1.
const _ROC = (typeof OrientLock !== 'undefined') ? OrientLock.create({
  name: 'lector',
  eligible: () => !IS_MOBILE_PHONE ? 'no es un teléfono (PC o tablet)' : (RS.isEmbed ? 'lector incrustado (embed)' : ''),
  sheetFamily: idx => { const d = _panelDims(idx); return d.pw > d.ph ? 'landscape' : 'portrait'; },
  getIdx: () => RS.idx,
  // Al empezar la espera: la hoja a la que se llega queda en su primer fotograma y sin temporizadores en marcha; al acabar,
  // todo arranca desde el principio (el reloj, _readerGifTick, estaba detenido en ese tiempo).
  onHold: on => { _resetPanelAnims(RS.idx); if (!on) _ensureGifLoop(); },
  hint: () => _readerToast(I18n.t('orient_tapHint'), 4500),
}) : null;
// Estado visible (informe ?diag=1, pruebas). Si el módulo no se hubiera cargado (caché antigua) el lector sigue como antes: inactivo.
const _RO = _ROC ? _ROC.state : { on: false, why: 'js/orient-lock.js no se cargó', off: false, idx: -1, timer: 0, type: null, seq: 0, touching: 0, touchAt: 0, t0: 0, log: [], lastSize: '', hold: false };

function _roInit() { if (_ROC) _ROC.init(); }

// Se llama desde _render() (punto común de TODA vía de acceso a una hoja: avanzar, retroceder, _rGoToPanel —botones de
// salto, barra de hojas, «volver a leer»—, el detector de scroll de los modos horizontal/vertical y el arranque). Solo
// actúa cuando cambia la hoja visible; el resto de llamadas a _render() (texto, fundidos, animaciones) cuestan una comparación.
function _roOnSheet() {
  // _pageNavSuppressUpdate: dibujados en segundo plano de OTRAS hojas (modo scroll: _plRenderSlide/_readerGifTick cambian
  // RS.idx un instante) — no son accesos del lector a esa hoja.
  if (!_ROC || !_RO.on || _pageNavSuppressUpdate || RS.idx === _RO.idx) return;
  // Arranque: los manejadores de resize del lector se enganchan 300 ms después de abrir (startReader/_startScrollReader);
  // un giro pedido antes pasaría sin que la hoja se re-encajara. En modos scroll se espera a que el desplazamiento se asiente.
  _ROC.onSheet(RS.idx, { delay: _RO.idx < 0 ? 500 : (RS.navMode === 'fixed' ? 40 : 220) });
}

function _roReport() { return _ROC ? _ROC.report() : '— giro nativo de la pantalla — inactivo: js/orient-lock.js no se cargó'; }

// ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
// v42.59 — PROTECCIÓN DE LOS 4 BOTONES DE ESQUINA CONTRA TOQUES INVOLUNTARIOS (pantallas táctiles)
// Petición de Alberto (2026-11-10): en el móvil, al girar la pantalla leyendo una obra, los dedos con los que se sujeta el
// teléfono acaban sobre los botones de las esquinas (_positionBtns los pega a la hoja, y la hoja cambia de sitio con el giro)
// y se activaba sin querer cualquiera de los cuatro: [ ] pantalla completa, ✕ cerrar, 1/1 ir a hoja y ⬇ descargar. Pidió:
// (1) que no funcionen hasta que el giro se haya hecho y (2) que funcionen manteniendo el dedo un poco más o con doble toque.
//
// Solo toques (pointerType 'touch'): ratón, lápiz y teclado siguen funcionando con un clic, como siempre. Es el patrón habitual
// de «mantener pulsado / doble toque para confirmar» (Android: la pulsación larga del sistema es de ≈ 400–500 ms) y respeta
// WCAG 2.5.2 (cancelación del puntero): la acción ocurre al SOLTAR y se aborta deslizando el dedo fuera.
//  · Pulsación larga: HOLD_MS con el dedo casi quieto. Un relleno amarillo (el de las barras de carga del lector) crece detrás del
//    texto del botón; al llenarse el borde se resalta y la acción ocurre al levantar el dedo (así el gesto del usuario es el de
//    soltar, que es el que Chrome exige para la pantalla completa).
//  · Doble toque: dos toques en el mismo botón, ≤ DOUBLE_MS entre ellos y casi en el mismo sitio.
//  · Un toque suelto no hace nada: el botón se resalta un instante y, si no llega el segundo toque, sale un aviso.
//  · Giro: desde el primer indicio (resize que cambia vertical↔horizontal, orientationchange, screen.orientation, o el sensor de
//    OrientLock, que lo nota antes de que el sistema gire la pantalla) y hasta SETTLE_MS tras el último, los botones no responden a
//    nada (se ven atenuados) y se descarta lo que estuviera a medias.
// Los manejadores de cada botón NO se tocan: esta capa decide qué gestos les llegan y, cuando uno vale, llama a btn.click().
// Interruptor de emergencia por dispositivo: ?rdguard=0 la desactiva (queda guardado) y ?rdguard=1 la reactiva.
// ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
const RG = {
  HOLD_MS: 500, DOUBLE_MS: 400, SETTLE_MS: 1200, SLOP: 14, DBL_SLOP: 30, HINT_EVERY: 5000,
  IDS: ['fullscreenToggle', 'closeBtn', 'pageNavToggle', 'offlineDlBtn'],
  on: false, why: 'sin iniciar', t0: 0,
  lockUntil: 0, lockTimer: 0, fam: '',
  press: null,                 // dedo puesto ahora: { btn, id, x, y, ready, moved, timer }
  tap: null, tapTimer: 0,      // primer toque a la espera del segundo
  pass: false,                 // true solo mientras la propia protección lanza btn.click()
  touchAt: -1e9, hintAt: -1e9,
  n: { arms: 0, ignored: 0, hold: 0, dbl: 0, hints: 0, blocked: 0 }, last: '', log: [],
};
function _rgWanted() {
  let q = null;
  try { q = _PL_QS.get('rdguard'); } catch (_) {}
  try {
    if (q === '0') { localStorage.setItem('cx_rdguard_off', '1'); return false; }
    if (q === '1') { localStorage.removeItem('cx_rdguard_off'); return true; }
    return localStorage.getItem('cx_rdguard_off') !== '1';
  } catch (_) { return q !== '0'; }
}
const _rgLocked = () => performance.now() < RG.lockUntil;
function _rgLog(m) {   // solo con el diagnóstico activado en este dispositivo (js/diag.js)
  if (!_cxDiagOn()) return;
  RG.log.push(((performance.now() - RG.t0) / 1000).toFixed(1) + 's ' + m);
  if (RG.log.length > 40) RG.log.shift();
}
function _rgAbortPress() {
  const p = RG.press;
  if (!p) return;
  clearTimeout(p.timer); p.btn.classList.remove('rd-holding', 'rd-ready'); RG.press = null;
}
function _rgAbortTap() {
  clearTimeout(RG.tapTimer);
  if (RG.tap) { RG.tap.btn.classList.remove('rd-armed'); RG.tap = null; }
}
// Indicio de giro: los botones quedan inertes hasta SETTLE_MS después del último indicio (el dedo tarda en recolocarse).
function _rgArm(why) {
  if (!RG.on) return;
  RG.lockUntil = performance.now() + RG.SETTLE_MS;
  RG.n.arms++; RG.last = why;
  document.documentElement.classList.add('rd-rotating');
  _rgAbortPress(); _rgAbortTap();
  clearTimeout(RG.lockTimer);
  RG.lockTimer = setTimeout(_rgRelease, RG.SETTLE_MS + 20);
  _rgLog('giro → botones inertes (' + why + ')');
}
function _rgRelease() {
  const left = RG.lockUntil - performance.now();
  if (left > 0) { RG.lockTimer = setTimeout(_rgRelease, left + 20); return; }
  document.documentElement.classList.remove('rd-rotating');
  _rgLog('botones operativos de nuevo');
}
function _rgHint() {
  const now = performance.now();
  if (now - RG.hintAt < RG.HINT_EVERY) return;
  RG.hintAt = now; RG.n.hints++;
  _readerToast(I18n.t('reader_guardHint'), 2600);
}
function _rgFire(btn, how) {
  btn.classList.remove('rd-armed', 'rd-holding', 'rd-ready');
  btn.classList.add('rd-fired');
  setTimeout(() => btn.classList.remove('rd-fired'), 300);
  if (how === 'larga') RG.n.hold++; else RG.n.dbl++;
  _rgLog('activado ' + btn.id + ' (' + how + ')');
  RG.pass = true;
  try { btn.click(); } finally { RG.pass = false; }
}
// ¿Este clic viene de un dedo? Chrome/Android: click.pointerType === 'touch'. Safari/iOS: sin pointerType → se mira el último toque.
const _rgTouchClick = e => e.pointerType === 'touch' || (e.pointerType === undefined && performance.now() - RG.touchAt < 800);
function _rgBind(btn) {
  btn.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    RG.touchAt = performance.now();
    if (!e.isPrimary || btn.disabled) return;
    if (_rgLocked()) { RG.n.ignored++; return; }          // girando: ni relleno ni aviso
    _rgAbortPress();                                        // otra pulsación a medias (dedo perdido): se descarta
    if (RG.tap && RG.tap.btn !== btn) _rgAbortTap();        // el primer toque era de OTRO botón: ya no cuenta
    const p = { btn, id: e.pointerId, x: e.clientX, y: e.clientY, ready: false, moved: false, timer: 0 };
    p.timer = setTimeout(() => { if (RG.press === p && !p.moved) { p.ready = true; btn.classList.add('rd-ready'); } }, RG.HOLD_MS);
    RG.press = p;
    btn.classList.add('rd-holding');
  });
  btn.addEventListener('pointermove', e => {
    const p = RG.press;
    if (!p || p.moved || e.pointerId !== p.id) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > RG.SLOP) {   // el dedo se desliza: ni toque ni pulsación larga
      p.moved = true; clearTimeout(p.timer); btn.classList.remove('rd-holding', 'rd-ready');
    }
  });
  btn.addEventListener('pointerup', e => {
    if (e.pointerType !== 'touch') return;
    RG.touchAt = performance.now();
    const p = RG.press;
    if (!p || p.btn !== btn || e.pointerId !== p.id) return;
    clearTimeout(p.timer); btn.classList.remove('rd-holding', 'rd-ready'); RG.press = null;
    if (p.moved || btn.disabled || _rgLocked()) return;
    if (p.ready) { _rgAbortTap(); _rgFire(btn, 'larga'); return; }
    const now = performance.now(), t = RG.tap;
    if (t && t.btn === btn && now - t.t <= RG.DOUBLE_MS && Math.hypot(e.clientX - t.x, e.clientY - t.y) <= RG.DBL_SLOP) {
      _rgAbortTap(); _rgFire(btn, 'doble'); return;
    }
    _rgAbortTap();
    RG.tap = { btn, t: now, x: e.clientX, y: e.clientY };
    btn.classList.add('rd-armed');
    RG.tapTimer = setTimeout(() => { const had = RG.tap; _rgAbortTap(); if (had) _rgHint(); }, RG.DOUBLE_MS);
  });
  btn.addEventListener('pointercancel', e => { if (e.pointerType === 'touch') _rgAbortPress(); });
  // Un dedo nunca llega a los manejadores del botón por su cuenta (ni touchend —el de ✕ cerraba también aquí— ni el clic que le sigue):
  // solo lo hace un gesto válido, vía btn.click() de _rgFire.
  btn.addEventListener('touchend', e => { RG.touchAt = performance.now(); if (e.cancelable) e.preventDefault(); e.stopImmediatePropagation(); }, { capture: true, passive: false });
  btn.addEventListener('click', e => {
    if (RG.pass || !_rgTouchClick(e)) return;
    RG.n.blocked++;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  btn.addEventListener('contextmenu', e => { if (performance.now() - RG.touchAt < 1500) e.preventDefault(); }, true);   // pulsación larga de Android
}
function _rgInstall() {
  if (RG.on) return;
  if (RS.isEmbed) { RG.why = 'lector incrustado (embed)'; return; }
  if (!_rgWanted()) { RG.why = 'desactivada en este dispositivo (?rdguard=0)'; return; }
  RG.on = true; RG.why = ''; RG.t0 = performance.now();
  const root = document.documentElement;
  root.classList.add('rd-guard');
  root.style.setProperty('--rd-hold-ms', RG.HOLD_MS + 'ms');
  RG.IDS.forEach(id => { const b = document.getElementById(id); if (b) _rgBind(b); });
  // Indicios de giro
  RG.fam = window.innerWidth > window.innerHeight ? 'l' : 'p';
  window.addEventListener('resize', () => {
    const f = window.innerWidth > window.innerHeight ? 'l' : 'p';
    if (f !== RG.fam) { RG.fam = f; _rgArm('resize → ' + (f === 'l' ? 'horizontal' : 'vertical')); }
  });
  window.addEventListener('orientationchange', () => _rgArm('orientationchange'));
  try { screen.orientation.addEventListener('change', () => _rgArm('screen.orientation → ' + screen.orientation.type)); } catch (_) {}
  // El sensor de OrientLock nota el giro físico antes de que el sistema gire la pantalla (solo si está en marcha en este teléfono)
  try { if (typeof OrientLock !== 'undefined' && OrientLock.sense && OrientLock.sense.onChange) OrientLock.sense.onChange(f => _rgArm('sensor → ' + (f || 'plano'))); } catch (_) {}
}
function _rgReport() {
  const n = RG.n;
  const out = ['— protección de los botones de esquina — ' + (RG.on ? 'ACTIVA · giros detectados ' + n.arms + (RG.last ? ' (último: ' + RG.last + ')' : '') +
    ' · toques ignorados por el giro ' + n.ignored + ' · activaciones ' + n.hold + ' largas + ' + n.dbl + ' dobles · clics táctiles bloqueados ' + n.blocked +
    ' · avisos ' + n.hints + ' · ahora ' + (_rgLocked() ? 'INERTES (giro)' : 'operativos') : 'inactiva: ' + RG.why)];
  RG.log.slice(-12).forEach(l => out.push('   ' + l));
  return out.join('\n');
}

// ── ARRANQUE ─────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {

  const params = new URLSearchParams(window.location.search);
  const id     = params.get('id');
  const draft  = params.get('draft');   // token de borrador (obra no publicada)
  const wantsFs = params.get('fs') === '1'; // heredar fullscreen de la app

  // Modo embed: incrustado en iframe desde admin/expositor
  RS.isEmbed = params.get('embed') === '1' || window.self !== window.top;

  // Cerrar SIEMPRE intenta volver en el historial de ESTA pestaña/ventana y,
  // si no hay nada a lo que volver, cerrarla — nunca navegar de vuelta a la
  // app. NUEVO (pedido explícito de Alberto): el lector se abre ahora en
  // una pestaña nueva (ver home.js/my-works.js/admin.js — window.open), así
  // que la app nunca se abandona al leer una obra; cerrar el lector debe
  // cerrar SOLO esa pestaña, no "volver" a ningún sitio de la app (que ni
  // se ha movido de donde estaba).
  //
  // Antes esto navegaba con window.location.href = base + '#my-works'
  // siempre que se abría "desde dentro de la app" (parámetro from=app, ya
  // retirado) — además de forzar una recarga completa de index.html cada
  // vez (repetía la animación de bienvenida, otro bug ya corregido antes),
  // volvía SIEMPRE a "my-works" aunque la obra se hubiera abierto desde
  // "index".
  //
  // Con pestaña nueva como vía principal, esta misma lógica (antes solo
  // para "acceso externo por enlace compartido") ya vale también para el
  // caso, más raro, de que el navegador bloquee window.open y la app tenga
  // que recurrir a navegar en la MISMA pestaña como último recurso (ver
  // _openReaderTab en utils.js): si eso pasa, history.length será > 1 (la
  // app queda justo antes en el historial de esa pestaña) y "atrás" vuelve
  // exactamente a la vista de la que se vino, fuera index o my-works — sin
  // necesitar distinguir el origen a mano.
  const _doClose = () => {
    if (history.length > 1) { history.back(); return; }
    window.close();
    setTimeout(() => {
      _readerToast(I18n.t('reader_closeTabHint'), 4000);
    }, 300);
  };

  const _closeAction = RS.isEmbed
    ? _embedClose
    : () => {
        // Salir de fullscreen primero si está activo, luego cerrar
        if (document.fullscreenElement || document.webkitFullscreenElement) {
          const exit = document.exitFullscreen || document.webkitExitFullscreen;
          if (exit) { exit.call(document).then(_doClose).catch(_doClose); return; }
        }
        _doClose();
      };
  if (RS.isEmbed) document.body.classList.add('embed-mode');
  _rgInstall(); // v42.59: protección de los 4 botones de esquina contra toques involuntarios — ver su bloque más arriba
  _roInit(); // giro nativo de la pantalla según la hoja (solo teléfono) — ver el bloque «GIRO NATIVO» más arriba

  // Si la app estaba en fullscreen, entrar en fullscreen.
  // Intentamos inmediatamente (el tap en "Leer" puede servir como gesto activador
  // en navegadores modernos). Si el navegador lo rechaza, esperamos al primer gesto.
  if (wantsFs && !RS.isEmbed) {
    const _enterFsOnce = () => {
      const req = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
      if (req) req.call(document.documentElement).catch(() => {});
      document.removeEventListener('click',      _enterFsOnce);
      document.removeEventListener('touchstart', _enterFsOnce);
      document.removeEventListener('keydown',    _enterFsOnce);
    };
    // Intento inmediato (herencia del gesto de navegación)
    const _reqFs = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
    if (_reqFs) {
      _reqFs.call(document.documentElement).catch(() => {
        // Si falla, esperar al primer gesto explícito
        // No añadimos 'click' — consumiría el primer tap en los créditos
        document.addEventListener('touchstart', _enterFsOnce, { once: true });
        document.addEventListener('keydown',    _enterFsOnce, { once: true });
      });
    }
  }

  // Botón cerrar: siempre visible, pegado a la hoja por _positionBtns()
  const closeBtnEl = document.getElementById('closeBtn');
  if (closeBtnEl) {
    closeBtnEl.addEventListener('click', _closeAction);
    closeBtnEl.addEventListener('touchend', e => { e.stopPropagation(); _closeAction(); }, { passive: false });
  }

  // Botón fullscreen: listener directo en gesto de usuario (igual que header.js)
  const fsBtn = document.getElementById('fullscreenToggle');
  if (fsBtn) {
    fsBtn.addEventListener('touchend', e => { e.stopPropagation(); }, { passive: false });
    fsBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      if (RS.isEmbed) {
        // En iframe: pedir al padre que ponga el iframe en fullscreen
        try { window.parent.postMessage({ type: 'reader:fullscreen' }, '*'); } catch(_) {}
        return;
      }
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        (document.exitFullscreen || document.webkitExitFullscreen || function(){}).call(document);
      } else {
        if (typeof Fullscreen !== 'undefined') {
          Fullscreen.enter().catch(() => {});
        } else {
          const el = document.documentElement;
          const req = el.requestFullscreen || el.webkitRequestFullscreen;
          if (req) req.call(el, { navigationUI: 'hide' }).catch(() => {});
        }
      }
    });
    document.addEventListener('fullscreenchange',       _onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', _onFullscreenChange);
  }

  // Archivo standalone (descargado para distribuir fuera de la app, ver
  // _buildStandaloneBundle): la obra viene incrustada en la propia página,
  // sin id ni token — no hace falta ni hay red de por medio.
  if (window.__EMBEDDED_WORK__) {
    _startFromOfflineSnapshot(window.__EMBEDDED_WORK__, { standalone: true });
    return;
  }

  // Obra preparada por la app en este dispositivo, sin pasar por la nube (v42.82, ver loadLocal).
  const local = params.get('local');
  if (local) { loadLocal(local, params.get('share') === '1'); return; }

  if (draft) { loadDraft(draft); return; }
  if (id)    { loadWork(id);     return; }
  showError(I18n.t('reader_errorNoWorkId'));
});


function _onFullscreenChange() {
  const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
  const btn  = document.getElementById('fullscreenToggle');
  if (btn) btn.textContent = isFs ? '[ ✕ ]' : '[ ]';
}

function _embedClose() {
  history.back();
}

// ── CARGA DESDE SUPABASE ─────────────────────────────────────
async function loadWork(workId) {
  setLoadingMsg(I18n.t('reader_loadingWork'));
  try {
    const work = await sbGet('works?id=eq.' + workId + '&published=eq.true');
    if (!work || !work.length) { showError(I18n.t('reader_errorWorkNotFound')); return; }

    setLoadingMsg(I18n.t('reader_loadingPages'));
    // v41.52 — CARGA PROGRESIVA (ver el bloque «CARGA PROGRESIVA» más abajo): solo la lista de hojas
    // (ligera); las capas/textos/imágenes se piden hoja a hoja. El lector se abre en cuanto la hoja 1
    // está lista y el resto se va trayendo en segundo plano.
    const _panelRows = await _plFetchPanelList(sbGet, workId);
    if (!_panelRows || !_panelRows.length) { showError(I18n.t('reader_errorNoPages')); return; }
    document.title = (work[0].title || I18n.t('reader_defaultWorkTitle')) + ' — ComXow';
    RS._workId     = workId;
    RS._workAuthor = work[0].author_name || "";
    RS._workSocial = work[0].social      || "";
    RS._workTitle  = work[0].title       || '';
    RS.navMode     = work[0].nav_mode    || 'fixed';
    // Actualizar meta OG con datos reales de la obra
    _updateOGMeta(work[0].title, work[0].author_name, work[0].cover_url);
    // Esqueletos de todas las hojas + hoja de créditos como último panel (se trata como hoja normal) y
    // hoja 1 lista. La copia "limpia" para la descarga offline (RS._sourcePanels) la va dejando cada hoja
    // al prepararse, justo antes de que la decodificación añada estado de ejecución a sus capas.
    await _plBoot(_panelRows, sbGet);
    startReader();
    _plStartBackground();

  } catch(err) {
    console.error('Error:', err);
    // Sin red (o Supabase inalcanzable): comprobar si hay una copia
    // descargada para lectura offline de esta misma obra antes de rendirse.
    try {
      const _offline = await _offlineLoad(workId);
      if (_offline) { await _startFromOfflineSnapshot(_offline); return; }
    } catch(_e) {}
    showError(I18n.t('reader_errorConnection'));
  }
}

// ── CARGA BORRADOR (obra no publicada, acceso por token) ─────
async function loadDraft(token) {
  setLoadingMsg(I18n.t('reader_loadingDraft'));
  try {
    // Intento 1: acceso público por UUID (funciona cuando la RLS lo permite para todos)
    let work = null;
    let useAuth = false;
    try { work = await sbGet('works?id=eq.' + token); } catch(_) {}

    // Intento 2: con JWT del autor autenticado en este navegador (fallback)
    if (!work || !work.length) {
      try { work = await sbGetAuth('works?id=eq.' + token); useAuth = !!work?.length; } catch(_) {}
    }

    if (!work || !work.length) {
      showError(I18n.t('reader_errorDraftNotAvailable'));
      return;
    }

    setLoadingMsg(I18n.t('reader_loadingPages'));
    // Carga progresiva — ver el mismo criterio en loadWork(). Con el JWT del autor si hizo falta para
    // leer la obra, también para las peticiones hoja a hoja.
    const _sbFetchPanels = useAuth ? sbGetAuth : sbGet;
    const _panelRows = await _plFetchPanelList(_sbFetchPanels, token);
    if (!_panelRows || !_panelRows.length) { showError(I18n.t('reader_errorNoPages')); return; }
    document.title = (work[0].title || I18n.t('reader_defaultDraftTitle')) + ' — ComXow';
    RS._workId     = token;
    RS._workAuthor = work[0].author_name || '';
    RS._workSocial = work[0].social      || '';
    RS._workTitle  = work[0].title       || '';
    RS.navMode     = work[0].nav_mode    || 'fixed';
    // Copia limpia para descarga/exportación offline (RS._sourcePanels, la deja cada hoja al prepararse)
    // — ver el mismo criterio en loadWork(). Alberto: los borradores también deben poder descargarse
    // (un autor puede querer probar la distribución antes de publicar).
    _updateOGMeta(work[0].title, work[0].author_name, work[0].cover_url);
    await _plBoot(_panelRows, _sbFetchPanels);
    startReader();
    _plStartBackground();
  } catch(err) {
    console.error('Error loadDraft:', err);
    try {
      const _offline = await _offlineLoad(token);
      if (_offline) { await _startFromOfflineSnapshot(_offline); return; }
    } catch(_e) {}
    showError(I18n.t('reader_errorLoadingDraft'));
  }
}

// ── OBRA DEL DISPOSITIVO (v42.82) ────────────────────────────
// reader/index.html?local=<clave>: la app deja la obra preparada en este dispositivo (js/local-reading.js) — las
// mismas filas que tendría en la nube (obra propia sin subir) o la instantánea de un archivo recibido. Nada se sube.
async function loadLocal(key, share) {
  setLoadingMsg(I18n.t('reader_loadingWork'));
  try {
    const rec = await CxLocal.get(key);
    if (!rec) { showError(I18n.t('reader_errorLocalGone')); return; }
    if (rec.kind === 'file') {
      _rdLockToDevice();
      await _startFromOfflineSnapshot(rec.snapshot, { standalone: true });
      return;
    }
    _SS.started = true; _SS.on = false; // sin caché de sesión: los datos ya están en el dispositivo
    const w = rec.work;
    RS._localKey   = key;
    RS._workId     = 'local-' + w.id;
    RS._workAuthor = w.author_name || '';
    RS._workSocial = w.social      || '';
    RS._workTitle  = w.title       || '';
    RS.navMode     = w.nav_mode    || 'fixed';
    document.title = (w.title || I18n.t('reader_defaultWorkTitle')) + ' — ComXow';
    await _plBoot(rec.panels.map(p => Object.assign({}, p)), _rdLocalFetch(rec));
    startReader();
    _plStartBackground();
    if (share) _rdShareFile();
  } catch (err) {
    console.error('Error loadLocal:', err);
    showError(I18n.t('reader_errorLocalGone'));
  }
}

// Las mismas consultas que el lector hace a la nube, respondidas con lo preparado en el dispositivo.
function _rdLocalFetch(rec) {
  return async path => {
    let m = /^(panel_layers|panel_texts)\?panel_id=eq\.([^&]+)/.exec(path);
    if (m) {
      const r = rec.rows[m[2]];
      return ((r && (m[1] === 'panel_layers' ? r.layers : r.texts)) || []).map(x => Object.assign({}, x));
    }
    m = /^panels\?id=eq\.([^&]+)&select=data_url/.exec(path);
    if (m) return [{ data_url: (rec.rows[m[1]] && rec.rows[m[1]].dataUrl) || null }];
    throw new Error('Consulta no disponible en local: ' + path);
  };
}

// Archivo recibido de otra persona: desde aquí la página solo carga lo que viene dentro del archivo (o lo de la propia
// Comxow): ninguna dirección de terceros que delate a quien lo abre (CSP, la política de seguridad del navegador).
function _rdLockToDevice() {
  const own = "'self' data: blob:";
  const m = document.createElement('meta');
  m.httpEquiv = 'Content-Security-Policy';
  m.content = ['img-src ' + own, 'media-src ' + own, 'connect-src ' + own, 'font-src ' + own + ' ' + _CX_FONTS_WORKER,
    "frame-src 'none'", "object-src 'none'", "form-action 'none'"].join('; ');
  document.head.appendChild(m);
}

// ── DESCARGA PARA LECTURA OFFLINE ─────────────────────────────
// Guarda en el propio dispositivo, en IndexedDB, todo lo que el LECTOR
// necesita para mostrar la obra sin red — no una copia editable del
// proyecto (eso vive aparte, en el almacenamiento del editor/WorkStore,
// dentro de la app principal): solo lo que ya se descarga hoy para leer
// (paneles, capas, textos, imágenes de fondo/animaciones ya resueltas a
// data URL) más los metadatos mínimos (título, autor, red social, modo de
// navegación). Base de datos separada de las del editor (cxAutosave,
// cxAnims, cxBiblioteca) — el lector es un contexto de solo lectura.
const _OFFLINE_DB   = 'cxReaderOffline';
const _OFFLINE_STORE = 'works';

function _offlineDbOpen() {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(_OFFLINE_DB, 1);
      req.onupgradeneeded = e => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(_OFFLINE_STORE)) db.createObjectStore(_OFFLINE_STORE);
      };
      req.onsuccess = e => resolve(e.target.result);
      req.onerror   = () => reject(req.error);
    } catch(e) { reject(e); }
  });
}

async function _offlineSave(workId, snapshot) {
  const db = await _offlineDbOpen();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(_OFFLINE_STORE, 'readwrite');
      tx.objectStore(_OFFLINE_STORE).put(snapshot, workId);
      tx.oncomplete = () => resolve(true);
      tx.onerror    = () => reject(tx.error);
    } catch(e) { reject(e); }
  });
}

async function _offlineLoad(workId) {
  try {
    const db = await _offlineDbOpen();
    return await new Promise(resolve => {
      const tx  = db.transaction(_OFFLINE_STORE, 'readonly');
      const req = tx.objectStore(_OFFLINE_STORE).get(workId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror   = () => resolve(null);
    });
  } catch(e) { return null; }
}

// ¿Hay copia offline de esta obra? Solo comprueba que exista la clave: leer el registro entero (get) traería a memoria
// TODAS las hojas de la copia solo para decidir si se enseña ⬇ o ✓ (v41.68).
async function _offlineHas(workId) {
  try {
    const db = await _offlineDbOpen();
    return await new Promise(resolve => {
      const st  = db.transaction(_OFFLINE_STORE, 'readonly').objectStore(_OFFLINE_STORE);
      const req = typeof st.getKey === 'function' ? st.getKey(workId) : st.get(workId);
      req.onsuccess = () => resolve(req.result !== undefined && req.result !== null);
      req.onerror   = () => resolve(false);
    });
  } catch(e) { return false; }
}


// Construye la instantánea a partir de RS._sourcePanels (copia limpia que
// deja cada hoja al prepararse, justo antes de decodificarla — ver
// _plParse). Lo único que en ese punto todavía es una URL de red sin
// resolver es el GIF importado (layer._gifUrl, bucket 'anims') — las
// imágenes estáticas ya vienen como data URL embebida en layer_data, y el
// APNG animado ya se resolvió a _apngSrc al bajar la hoja (_plFetchRaw).
// Se descarga aquí, una sola vez, específicamente para la instantánea
// (evita depender del estado ya decodificado en RS.panels, que mezclaría
// campos de ejecución difíciles de enumerar por completo).
//
// v41.52: con la carga progresiva las hojas llegan de una en una, así que
// antes de nada se fuerza (sin pausas por interacción) a tener TODAS —
// una copia para leer sin conexión con hojas a medias no serviría de nada.
// Si alguna no se puede traer, no se genera la copia (el llamador avisa).
//
// v42.27: las hojas salen de la caché de la lectura (ver «CACHÉ DE SESIÓN DEL LECTOR»): con la obra ya completa en ella la
// descarga no pide NADA a Supabase; si falta alguna hoja, solo se piden esas (y quedan guardadas para seguir leyendo). El GIF
// de una capa también sale de la caché si ya se bajó al leer (_animDownload: caché primero, red después).
async function _buildOfflineSnapshot() {
  if (!RS._sourcePanels) return null;
  // v41.68: las copias limpias de las hojas que no están en memoria se bajan y parsean aquí, sin decodificar (ver _plCollectSources).
  const _srcs = await _plCollectSources();
  if (!_srcs) return null;
  const panels = await Promise.all(_srcs.map(async panel => {
    const layers = await Promise.all((panel.layers || []).map(async layer => {
      if (layer.type === 'gif' && layer._gifUrl) {
        try {
          const d = await _animDownload(layer._gifUrl);
          if (d) layer._gifUrl = d;   // si falla (sin red, 404), se deja la URL original
        } catch(_) {} // sin red para este GIF concreto: se queda con la URL — se reintentará en la próxima descarga
      }
      return layer;
    }));
    return { ...panel, layers };
  }));
  return {
    workId:  RS._workId,
    title:   RS._workTitle  || '',
    author:  RS._workAuthor || '',
    social:  RS._workSocial || '',
    navMode: RS.navMode     || 'fixed',
    panels,
    savedAt: new Date().toISOString(),
  };
}

// Arranca el lector a partir de una instantánea guardada (sin red). Reusa
// la decodificación de siempre (_plDecode): layer._gifUrl con un data: URL
// en vez de una URL http funciona igual con fetch() (los data: URL están
// soportados de forma nativa), así que no hace falta ninguna rama de código
// aparte para decodificar GIF/APNG sin conexión. v41.52: la hoja 1 se
// prepara ya y las demás en segundo plano, como cuando la obra viene de la red.
//
// opts.standalone: true cuando se arranca desde un archivo HTML autónomo
// exportado con _buildStandaloneBundle (obra + lector + fuentes incrustados
// en un único archivo para distribuir fuera de la app) — a diferencia del
// repliegue automático de loadWork() al fallar la red, aquí NO hay ningún
// workId de la app al que asociar un futuro "volver a exportar", así que el
// botón de descarga (inferior derecha) se mantiene oculto.
async function _startFromOfflineSnapshot(snapshot, opts) {
  const standalone = !!(opts && opts.standalone);
  setLoadingMsg(standalone ? I18n.t('reader_loadingWork') : I18n.t('reader_loadingOfflineCopy'));
  RS._workId     = snapshot.workId;
  RS._workAuthor = snapshot.author  || '';
  RS._workSocial = snapshot.social  || '';
  RS._workTitle  = snapshot.title   || '';
  RS.navMode     = snapshot.navMode || 'fixed';
  document.title = (snapshot.title || I18n.t('reader_defaultWorkTitle')) + ' — ComXow';
  // Las capas de trabajo se clonan (_plSkeletonFromData) — RS._sourcePanels
  // (= snapshot.panels) debe quedar limpio para que una futura re-descarga
  // desde esta misma copia offline no arrastre estado.
  await _plBootOffline(snapshot.panels);
  // Fijar ANTES de startReader(): esa función ya llama a _setupOfflineBtn()
  // internamente, que se apoya en esta bandera para mantener oculto el
  // botón de descarga (ni hay red que usar en un repliegue offline, ni
  // tiene sentido "volver a exportar" desde dentro de un archivo standalone).
  RS._isOfflineSession = true;
  startReader();
  _plStartBackground();
  if (!standalone) _readerToast(I18n.t('reader_viewingOfflineCopy'), 3500);
}

// ── CARGA PANELES + CAPAS + TEXTOS ────────────────────────────
// Rellena RS.panels con capas del editor (panel_layers) y textos (panel_texts).
// panel_layers → render fiel por capas (imagen, draw, stroke, bubble, text)
// panel_texts  → lógica sequential (text_order, text_mode, contador)

// ── Libro de egress (v42.27) ──
// Misma anotación que EgressLedger (js/supabase-client.js): mismo localStorage 'cx_egress_v1', mismo formato { d: { día: { origen:
// { tipo: [peticiones, bytes] } } } }, origen 'rd' (lector). Cada lectura que baja datos de la nube lo apunta y «Mis obras» lo enseña.
// Se agrupa y se mezcla con lo guardado al escribir (dos pestañas no se pisan).
//
// v42.54 (petición de Alberto): igual que EgressLedger, el lector SOLO anota si este dispositivo tiene el diagnóstico activado (Administración →
// Diagnóstico de la app; js/diag.js, que el lector comparte por ser del mismo origen). Apagado de serie: _egNote no hace nada.
const _EG = { pend: {}, timer: 0 };
const _cxDiagOn = () => !!(window.CxDiag && window.CxDiag.on());
if (window.CxDiag) window.CxDiag.onOff(() => { _EG.pend = {}; clearTimeout(_EG.timer); _EG.timer = 0; });
function _egKind(url) {
  const u = String(url || '');
  const m = u.match(/supabase\.co\/rest\/v1\/([a-z_]+(?:\/[a-z_]+)?)/i);
  if (m) return m[1].toLowerCase();
  if (/supabase\.co\/storage\//i.test(u)) return 'storage';
  if (/supabase\.co\/auth\//i.test(u)) return 'auth';
  if (/supabase\.co/i.test(u)) return 'supabase';
  if (/workers\.dev|r2\.dev|cloudflarestorage/i.test(u)) return 'r2';
  return 'otros';
}
function _egFlush() {
  clearTimeout(_EG.timer); _EG.timer = 0;
  const p = _EG.pend; _EG.pend = {};
  if (!_cxDiagOn() || !Object.keys(p).length) return;
  try {
    let o = null;
    try { o = JSON.parse(localStorage.getItem('cx_egress_v1') || 'null'); } catch (_) {}
    if (!o || typeof o !== 'object' || !o.d || typeof o.d !== 'object') o = { d: {} };
    for (const day in p) {
      const dst = o.d[day] || (o.d[day] = {});
      for (const src in p[day]) {
        const s = dst[src] || (dst[src] = {});
        for (const k in p[day][src]) { const a = s[k] || (s[k] = [0, 0]); a[0] += p[day][src][k][0]; a[1] += p[day][src][k][1]; }
      }
    }
    const keep = Object.keys(o.d).sort().slice(-21);
    for (const day in o.d) if (keep.indexOf(day) < 0) delete o.d[day];
    localStorage.setItem('cx_egress_v1', JSON.stringify(o));
  } catch (_) {}
}
function _egNote(url, bytes) {
  if (!_cxDiagOn()) return;   // v42.54: diagnóstico apagado en este dispositivo → no se anota nada
  try {
    const b = +bytes; if (!(b >= 0)) return;
    const d = new Date(), day = d.getFullYear() + '-' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1) + '-' + (d.getDate() < 10 ? '0' : '') + d.getDate();
    const k = _egKind(url);
    const a = ((_EG.pend[day] || (_EG.pend[day] = {})).rd || (_EG.pend[day].rd = {}))[k] || (_EG.pend[day].rd[k] = [0, 0]);
    a[0]++; a[1] += b;
    if (!_EG.timer) _EG.timer = setTimeout(_egFlush, 4000);
  } catch (_) {}
}
window.addEventListener('pagehide', _egFlush);
document.addEventListener('visibilitychange', () => { if (document.hidden) _egFlush(); });

// ── Descompresión gzip de layer_data (CompressionStream W3C nativo) ──
const _CZ_PFX = 'gz:';

// ── Capas pesadas en R2 (v42.45) ─────────────────────────────────────────────────────────────────────────────────────────────
// Una capa pesada ya no lleva su texto en panel_layers.layer_data sino una referencia «r2:<sha256>:<bytes>»; el texto vive en R2
// con el hash por nombre (ruta /blobs/<sha> del Worker) y NUNCA cambia, así que el navegador lo guarda un año y R2 no cobra la
// salida de datos. Se resuelve justo al recibir las filas de una hoja (_plFetchRows), antes de guardarlas en la caché de sesión,
// de modo que el resto del lector sigue viendo el mismo layer_data de siempre. Si una capa no se puede bajar se LANZA el error:
// la hoja se reintenta como ante cualquier fallo de red; jamás se dibuja con la capa omitida en silencio.
const _XR_BASE = 'https://comxow-storage-worker.albertobicho.workers.dev/blobs/';
const _XR_RE = /^r2:([0-9a-f]{64}):(\d+)$/;
const _XR_PAR = 4;                 // descargas de capas pesadas a la vez
let _xrActive = 0;
const _xrWait = [];
function _xrAcquire() { if (_xrActive < _XR_PAR) { _xrActive++; return Promise.resolve(); } return new Promise(r => _xrWait.push(r)); }
function _xrRelease() { const n = _xrWait.shift(); if (n) n(); else _xrActive--; }
function _xrIsRef(s) { return typeof s === 'string' && s.length < 100 && s.charCodeAt(0) === 114 && _XR_RE.test(s); }
async function _xrFetchText(ref) {
  const m = _XR_RE.exec(ref);
  if (!m) throw new Error('Referencia de capa no válida');
  const sha = m[1], want = +m[2], url = _XR_BASE + sha;
  let lastErr = null;
  for (let n = 1; n <= 4; n++) {
    if (n > 1) await _plSleep(Math.min(6000, 800 * Math.pow(2, n - 2)) + Math.floor(Math.random() * 300));
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), 30000 + Math.round(want / 1048576) * 8000);
    try {
      const res = await fetch(url, { signal: ctl.signal });          // caché normal del navegador: el archivo es inmutable
      if (!res.ok) throw new Error('R2 ' + res.status);
      const buf = await res.arrayBuffer();
      clearTimeout(tm);
      if (want && buf.byteLength !== want) throw new Error('capa incompleta (' + buf.byteLength + ' de ' + want + ' bytes)');
      _egNote(url, buf.byteLength);                                   // libro de egress: va a «Archivos (R2)»
      _PL.stats.xr = (_PL.stats.xr || 0) + 1; _PL.stats.xrKB = (_PL.stats.xrKB || 0) + Math.round(buf.byteLength / 1024);
      return new TextDecoder('utf-8').decode(buf);
    } catch (e) { clearTimeout(tm); lastErr = e; }
  }
  throw new Error('No se pudo bajar una capa pesada (' + sha.slice(0, 10) + '…): ' + String((lastErr && lastErr.message) || lastErr));
}
// Sustituye en `rows` (filas de panel_layers de una hoja) las referencias por su texto, varias a la vez.
async function _xrResolveRows(rows) {
  const todo = (rows || []).filter(r => r && _xrIsRef(r.layer_data));
  if (!todo.length) return;
  await Promise.all(todo.map(async r => {
    await _xrAcquire();
    try { r.layer_data = await _xrFetchText(r.layer_data); }
    finally { _xrRelease(); }
  }));
}

// Descarga frames PNG desde bucket 'anims'
async function _animDownload(animUrl, onProg) {
  if (!animUrl) return null;
  // v42.27 — caché de sesión (ver «CACHÉ DE SESIÓN DEL LECTOR»): una animación ya bajada en esta lectura no se vuelve a pedir
  // al volver a una hoja soltada de memoria. Solo URLs de red: una data: URL (copia offline) ya está aquí entera y su texto no
  // vale de clave.
  const cacheable = /^https?:/i.test(animUrl);
  if (cacheable) {
    const hit = await _ssGetAnim(animUrl);
    if (hit) { try { if (onProg) onProg(hit.length, hit.length); } catch (_) {} return hit; }
  }
  const dataUrl = await _animFetchDataUrl(animUrl, onProg);
  if (dataUrl && cacheable) _ssPutAnim(animUrl, dataUrl);
  return dataUrl;
}
async function _animFetchDataUrl(animUrl, onProg) {
  // cache:'no-store' — el lector se comparte por enlace y lo puede abrir
  // cualquiera; si el navegador sirviera una copia cacheada de una
  // animación ya editada, quien lea la obra vería la versión antigua.
  const r = await fetch(animUrl, { cache: 'no-store' });
  if (!r.ok) return null;
  // v41.78 — con onProg(recibidos, total) se lee el cuerpo por trozos para alimentar la barra de carga (total 0 = desconocido).
  let blob;
  if (onProg && r.body && typeof r.body.getReader === 'function') {
    const total = parseInt(r.headers.get('content-length'), 10) || 0;
    const rd = r.body.getReader(), parts = []; let got = 0;
    try { onProg(0, total); } catch (_) {}
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      parts.push(value); got += value.length;
      try { onProg(got, total); } catch (_) {}
    }
    blob = new Blob(parts, { type: r.headers.get('content-type') || '' });
  } else {
    blob = await r.blob();
  }
  if (/^https?:/i.test(animUrl)) _egNote(animUrl, blob.size); // v42.27: libro de egress (R2 se apunta aparte: no es de Supabase)
  return new Promise(res => {
    const fr = new FileReader();
    fr.onload  = e => res(e.target.result);
    fr.onerror = () => res(null);
    fr.readAsDataURL(blob);
  });
}

async function _czDecompress(str) {
  if (!str || !str.startsWith(_CZ_PFX)) return str;
  const b64 = str.slice(_CZ_PFX.length);
  // Intentar atob completo primero; si falla (base64 corrupto), chunk a chunk
  let bytes = null;
  try {
    const rem0 = b64.length % 4;
    const bin0 = atob(rem0 ? b64 + '===='.slice(rem0) : b64);
    bytes = new Uint8Array(bin0.length);
    for (let j = 0; j < bin0.length; j++) bytes[j] = bin0.charCodeAt(j);
  } catch(e) {
    const parts = []; let byteLen = 0;
    for (let i = 0; i < b64.length; i += 4) {
      const slice = b64.slice(i, i + 4);
      if (slice.length < 4) continue;
      try {
        const bin = atob(slice);
        const part = new Uint8Array(bin.length);
        for (let j = 0; j < bin.length; j++) part[j] = bin.charCodeAt(j);
        parts.push(part); byteLen += part.length;
      } catch(e2) { continue; }
    }
    if (!byteLen) return str;
    bytes = new Uint8Array(byteLen);
    let off2 = 0;
    for (const p of parts) { bytes.set(p, off2); off2 += p.length; }
  }
  // Pako primero — más fiable en Android WebView
  if (typeof pako !== 'undefined') {
    try {
      const result = new TextDecoder().decode(pako.inflate(bytes));
      if (result && result.length > 0) return result;
    } catch(e) {}
  }
  if (typeof DecompressionStream === 'undefined') return str;
  try {
    const ds = new DecompressionStream('gzip');
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const chunks = [];
    const reader2 = ds.readable.getReader();
    let done, value;
    while (!({ done, value } = await reader2.read(), done)) chunks.push(value);
    const total = chunks.reduce((a,c)=>a+c.length,0);
    const merged = new Uint8Array(total);
    let off=0; for(const c of chunks){merged.set(c,off);off+=c.length;}
    return new TextDecoder().decode(merged);
  } catch(e) { return str; }
}

// ══════════════════════════════════════════════════════════════════════════
// CARGA PROGRESIVA (v41.52) — el lector se abre en cuanto la hoja 1 está lista
//
// Petición de Alberto: «Los tiempos de carga son excesivos [...] que la obra se abra cuando esté
// cargada la primera hoja y que las siguientes se vayan cargando en segundo plano, algo parecido a
// lo que hemos hecho para la edición» (v41.44/v41.45 en el editor).
//
// ANTES (todo o nada): una única petición panel_layers?panel_id=in.(TODAS) con las capas de todas las
// hojas (decenas de MB en una obra grande), descompresión + JSON.parse de TODAS, copia profunda de
// todo (RS._sourcePanels), descarga de cada APNG, decodificación de TODAS las imágenes/GIF/APNG y,
// en modo scroll, el dibujado de todas las hojas — y solo entonces se enseñaba la hoja 1.
//
// AHORA: se pide solo la lista de hojas (sin las miniaturas) y las capas/textos de la hoja 1; en
// cuanto está lista se abre el lector. El resto se va trayendo en segundo plano, hoja a hoja:
//   · Orden: de las más cercanas a la hoja que se está viendo (con preferencia hacia delante) a las
//     más lejanas. Al navegar, el orden se recalcula; si se llega a una hoja que aún no está, se enseña
//     «Cargando hoja N…» y se carga YA (prioridad máxima, sin pausas) — al terminar se pinta sola.
//   · Dos carriles: RED (hasta _PL.netMax descargas a la vez, con un tope de hojas descargadas a la
//     espera de ser preparadas, para acotar la memoria) y CPU (descomprimir/parsear/decodificar, de
//     una en una y troceado). Las fuentes de cada hoja se esperan fuera del carril de CPU.
//   · Como en el editor (v41.45), el trabajo de CPU en segundo plano NO compite con el usuario: se
//     detiene mientras haya puntero pulsado, gesto/pellizco, scroll o fundido en curso, entrada
//     reciente (calma mínima), pestaña oculta o entrada pendiente (isInputPending) y trabaja en los
//     huecos del navegador (requestIdleCallback). La hoja que se está viendo no espera nunca, y
//     mientras ella esté cargándose el segundo plano se queda quieto para dejarle toda la capacidad.
//   · Fallos de red: cada hoja se reintenta sola con espera creciente (también al volver la red); la
//     hoja que se está viendo enseña el aviso de error mientras tanto.
//   · Scroll (horizontal/vertical): al recorrer de golpe varias hojas sin cargar solo se pide la hoja
//     donde se detiene el desplazamiento (_plSettleWait), no cada una por la que se pasa.
//
// Lo que NO cambia: el dibujado (_render y sus funciones, idéntico al del editor), la navegación, los
// botones de autor, los créditos, la descarga offline (espera a tener todas las hojas — ver
// _buildOfflineSnapshot) ni el archivo standalone. La fuente de cada hoja sigue siendo exactamente la
// misma (panel_layers/panel_texts de esa hoja), solo que pedida hoja a hoja.
//
// Estados de una hoja (panel._st): 'idle' (sin datos) → 'fetching' → 'fetched' (datos en memoria,
// sin decodificar) → 'preparing' → 'ready'. Un fallo la devuelve a 'idle'/'fetched' con espera
// (panel._retryAt); 'error' = reintentos agotados (se reintenta al llegar a ella o al volver la red).
// ══════════════════════════════════════════════════════════════════════════
const _PL = {
  on:        false,   // el planificador solo actúa una vez abierto el lector (la hoja 1 tiene prioridad absoluta antes)
  bg:        false,   // trabajo en segundo plano permitido (tras un breve calentamiento al abrir)
  forceAll:  false,   // descarga offline pedida: traer TODO ya, sin pausas por interacción
  netMax:    3,       // hojas descargándose a la vez en segundo plano
  bufMax:    3,       // hojas descargadas a la espera de preparación (acota la memoria)
  cpuMax:    1,       // hojas preparándose a la vez en segundo plano
  maxTries:  6,       // reintentos antes de rendirse con una hoja que no es la actual
  netActive: 0, cpuActive: 0,
  scheduled: false, retryTimer: null, busyTimer: null, settleTimer: null,
  lastInput: 0, ptrDown: 0, scrollUntil: 0, lastScroll: 0, arrIdx: -1, arrivedAt: 0, watching: false,
  allWaiters: [],
  keep: null,         // v41.68 — índices de hoja que pueden estar en memoria (ventana, ver _plKeepSet); null = sin límite
  scanBusy: false,    // v41.68 — escaneo de botones «ir a hoja» de una hoja fuera de la ventana en curso (ver _plStartScan)
  stats: { fetched: 0, prepared: 0, retries: 0, errors: 0, evicted: 0, scanned: 0, native: 0, nativeFail: 0, gated: 0, paused: {}, netRows: 0, navPre: 0, warmed: 0, warmJobs: 0, warmMs: 0, warmCut: 0 },
  nativeErr:  '',     // v41.78 — último motivo por el que AnimNative recurrió a UPNG (diagnóstico)
};
// Interruptores de la ventana de memoria (v41.68), solo para pruebas y diagnóstico:
//   ?rdwin=all → sin ventana (el comportamiento de antes de v41.68: todas las hojas acaban en memoria)
//   ?rdahead=N · ?rdbehind=N · ?rdmem=MB → hojas por delante / por detrás / tope de memoria estimada
const _PL_QS = (function () { try { return new URLSearchParams(location.search); } catch (_) { return new URLSearchParams(''); } })();

// ══════════════════════════════════════════════════════════════════════════
// CACHÉ DE SESIÓN DEL LECTOR (v42.27)
//
// Alberto: «en la lectura se borran y descargan continuamente hojas, deberían descargarse una sola vez y permanecer cacheadas
// y borrarse en el momento de abandonarse la obra, ya que la obra debe verse siempre actualizada». La ventana de memoria
// (v41.68) suelta las hojas que quedan lejos de la actual para que Android no mate la página, y hasta ahora, al volver a una
// hoja soltada, se pedía TODO otra vez a la nube (y las animaciones a R2); además el escaneo de botones «ir a hoja» bajaba el
// layer_data de cada hoja lejana solo para tirarlo y volver a bajarlo al llegar a ella. En el plan Free de Supabase eso es
// egress (la cuota que se agotó el 28-oct-2026) y en un móvil con mala cobertura, esperas.
//
// AHORA lo que se baja en esta lectura se guarda en el propio dispositivo —en IndexedDB, que va a disco y no ocupa memoria
// de la página (lo que cuenta en un móvil de gama baja)— y, cuando el lector vuelve a pedir esa hoja, se lee de ahí en
// milisegundos, sin red. Son las MISMAS filas que se bajaron, así que lo que se enseña no cambia: solo no se repite la petición.
//  · Una base de datos por lectura (cxrs-<id al azar>). Al abandonar la obra (pagehide) se borra entera con un deleteDatabase.
//    Una lectura nueva empieza siempre vacía: la obra se baja de nuevo de la nube, así que se ve tal como está ahora. Dentro
//    de una misma lectura, una hoja guardada hace más de _SS_MAX_AGE_MS se vuelve a pedir.
//  · Si el navegador cierra la página sin avisar (Android mata procesos), la base queda huérfana y la borra la siguiente
//    página de la app (lector o inicio) al arrancar. «Viva» = su página mantiene un Web Lock con el nombre de la base (el
//    navegador lo suelta solo cuando la página desaparece, también si la matan); sin Web Locks, un registro en localStorage
//    con la hora de la última actividad (se da por muerta a las 6 h sin tocarlo).
//  · Sin IndexedDB (modo privado de algún navegador, cuota llena…): copia en memoria con tope y, pasado el tope, se descarta
//    lo más antiguo. Es la única vía en la que la caché ocupa memoria de la página, y está acotada.
//  · ?rdsess=0 la desactiva (el comportamiento de antes) · ?rdsess=ram fuerza la vía en memoria (pruebas / diagnóstico).
// Es la caché «de sesión» de los visores de documentos (pdf.js conserva las páginas ya procesadas mientras el documento está
// abierto) con el patrón cache-first; no se ha copiado código de nadie.
// ══════════════════════════════════════════════════════════════════════════
const _SS_MAX_AGE_MS = 3 * 3600e3;   // una hoja guardada hace más de esto se vuelve a pedir (lecturas larguísimas)
const _SS_REG_KEY    = 'cx_rs_reg';  // { id de sesión: hora de la última actividad } — solo para navegadores sin Web Locks
const _SS_DEAD_MS    = 6 * 3600e3;   // sin Web Locks: una sesión sin actividad desde hace tanto se da por muerta
const _SS = {
  on: true, ramOnly: false, started: false, disposed: false, sid: '',
  dbP: null, db: null, mode: '',                 // mode: '' (sin abrir) | 'disk' | 'ram'
  haveR: new Set(), haveA: new Set(),            // lo que se sabe guardado (así lo que no está ni toca el disco)
  ram: new Map(), ramBytes: 0, ramMax: 0,        // vía en memoria (acotada): clave 'r|<id hoja>' / 'a|<url>' → { v, n }
  inflight: new Map(),                           // id de hoja → petición de filas en curso (la comparten escaneo y planificador)
  st: { hitR: 0, missR: 0, putR: 0, bytesR: 0, hitA: 0, putA: 0, bytesA: 0, ramEv: 0, err: '' },
};

function _ssRegRead() { try { const o = JSON.parse(localStorage.getItem(_SS_REG_KEY) || '{}'); return (o && typeof o === 'object') ? o : {}; } catch (_) { return {}; } }
function _ssRegWrite(o) { try { localStorage.setItem(_SS_REG_KEY, JSON.stringify(o)); } catch (_) {} }
function _ssRegTouch() { if (_SS.disposed || !_SS.sid) return; const o = _ssRegRead(); o[_SS.sid] = Date.now(); _ssRegWrite(o); }
function _ssRegDrop(sid) { const o = _ssRegRead(); if (sid in o) { delete o[sid]; _ssRegWrite(o); } }

// Arranque perezoso (la primera vez que hay algo que guardar): id de la lectura, Web Lock de «sigo viva», limpieza de
// restos de lecturas muertas y borrado al irse. Devuelve false si la caché está desactivada.
function _ssStart() {
  if (_SS.started) return _SS.on && !_SS.disposed;
  _SS.started = true;
  const q = _PL_QS.get('rdsess');
  if (q === '0') { _SS.on = false; return false; }
  if (q === 'ram') _SS.ramOnly = true;
  try {
    const a = new Uint8Array(8); crypto.getRandomValues(a);
    _SS.sid = Array.prototype.map.call(a, b => (b < 16 ? '0' : '') + b.toString(16)).join('');
  } catch (_) { _SS.sid = Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  const dm = Number(navigator.deviceMemory) || 0;
  _SS.ramMax = (dm ? Math.max(12, Math.min(64, dm * 12)) : 32) * 1048576;
  try { if (navigator.locks && navigator.locks.request) navigator.locks.request('cxrs-' + _SS.sid, () => new Promise(() => {})).catch(() => {}); } catch (_) {}
  _ssRegTouch();
  setInterval(_ssRegTouch, 60000);
  window.addEventListener('pagehide', e => { if (!e.persisted) _ssDispose(); });
  setTimeout(_ssPurgeStale, 3000);
  return true;
}

// Borra las bases de lecturas que ya no existen (la página murió sin avisar). No toca la propia ni las que siguen vivas.
async function _ssPurgeStale() {
  try {
    if (typeof indexedDB === 'undefined') return;
    const names = new Set(), reg = _ssRegRead();
    if (indexedDB.databases) { const l = await indexedDB.databases(); (l || []).forEach(d => { if (d && /^cxrs-/.test(d.name || '')) names.add(d.name); }); }
    Object.keys(reg).forEach(s => names.add('cxrs-' + s));
    names.delete('cxrs-' + _SS.sid);
    if (!names.size) return;
    let held = null;
    try { if (navigator.locks && navigator.locks.query) { const s = await navigator.locks.query(); held = new Set(((s && s.held) || []).map(x => x.name)); } } catch (_) {}
    const now = Date.now();
    names.forEach(n => {
      const sid = n.slice(5);
      const alive = held ? held.has(n) : (now - (reg[sid] || 0) < _SS_DEAD_MS);
      if (alive) return;
      try { indexedDB.deleteDatabase(n); } catch (_) {}
      _ssRegDrop(sid);
    });
  } catch (_) {}
}

// El lector abandona la obra: fuera TODO lo guardado de esta lectura.
function _ssDispose() {
  if (!_SS.started || _SS.disposed) return;
  _SS.disposed = true;
  _SS.ram.clear(); _SS.ramBytes = 0; _SS.haveR.clear(); _SS.haveA.clear(); _SS.inflight.clear();
  try { if (_SS.db) { _SS.db.close(); _SS.db = null; } } catch (_) {}
  try { if (_SS.sid) indexedDB.deleteDatabase('cxrs-' + _SS.sid); } catch (_) {}
  _ssRegDrop(_SS.sid);
}

function _ssOpen() {
  if (_SS.dbP) return _SS.dbP;
  _SS.dbP = new Promise(resolve => {
    const ram = why => { _SS.mode = 'ram'; if (why) _SS.st.err = String(why).slice(0, 80); resolve(null); };
    try {
      if (_SS.ramOnly || typeof indexedDB === 'undefined') return ram('');
      const req = indexedDB.open('cxrs-' + _SS.sid, 1);
      req.onupgradeneeded = e => { const db = e.target.result; db.createObjectStore('r'); db.createObjectStore('a'); };
      req.onsuccess = e => {
        const db = e.target.result;
        db.onversionchange = () => { try { db.close(); } catch (_) {} if (_SS.db === db) _SS.db = null; };   // otra página la borra (deleteDatabase): se aparta
        _SS.db = db; _SS.mode = 'disk'; resolve(db);
      };
      req.onerror = req.onblocked = () => ram(req.error && req.error.name);
    } catch (e) { ram(e && e.name); }
  });
  return _SS.dbP;
}

// ¿Cuánto pesa lo que se guarda? (para el tope de la vía en memoria y las estadísticas): el texto de las capas manda.
function _ssSizeRows(rec) {
  let n = 64;
  for (const r of (rec.layerRows || [])) n += (r.layer_data ? r.layer_data.length : 0) + 240;
  for (const t of (rec.texts || [])) n += 200 + (t && t.text ? String(t.text).length : 0);
  if (typeof rec.dataUrl === 'string') n += rec.dataUrl.length;
  return n;
}
function _ssForget(k) { (k.charAt(0) === 'r' ? _SS.haveR : _SS.haveA).delete(k.slice(2)); }
function _ssRamPut(k, v, n) {
  const old = _SS.ram.get(k);
  if (old) { _SS.ramBytes -= old.n; _SS.ram.delete(k); }
  if (n > _SS.ramMax) { _ssForget(k); return; }          // más grande que todo el tope: no se guarda (se pedirá de nuevo si hace falta)
  _SS.ram.set(k, { v, n }); _SS.ramBytes += n;
  while (_SS.ramBytes > _SS.ramMax && _SS.ram.size) {
    const first = _SS.ram.keys().next().value, e = _SS.ram.get(first);
    _SS.ram.delete(first); _SS.ramBytes -= e.n; _SS.st.ramEv++; _ssForget(first);
  }
}
function _ssRamGet(k) {
  const e = _SS.ram.get(k); if (!e) return undefined;
  _SS.ram.delete(k); _SS.ram.set(k, e);                  // el más reciente, al final
  return e.v;
}
// Escribe en disco (sin esperar: nadie depende de que termine) y, si falla —cuota, almacenamiento bloqueado—, lo deja en la vía en memoria.
function _ssWrite(store, key, val, n) {
  const k = store + '|' + key;
  _ssOpen().then(db => {
    if (_SS.disposed) return;
    if (!db) { _ssRamPut(k, val, n); return; }
    let failed = false;
    const fail = e => { if (failed) return; failed = true; _SS.st.err = String((e && e.name) || e || 'error').slice(0, 80); if (!_SS.disposed) _ssRamPut(k, val, n); };
    try {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(val, key);
      tx.onerror = () => fail(tx.error);
      tx.onabort = () => fail(tx.error);
    } catch (e) { fail(e); }
  });
}
function _ssRead(store, key) {
  return _ssOpen().then(db => new Promise(resolve => {
    if (!db || _SS.disposed) return resolve(undefined);
    try {
      const rq = db.transaction(store, 'readonly').objectStore(store).get(key);
      rq.onsuccess = () => resolve(rq.result);
      rq.onerror = () => resolve(undefined);
    } catch (_) { resolve(undefined); }
  }));
}

// Filas de una hoja guardadas en esta lectura → { layerRows, texts, dataUrl? } o null.
async function _ssGetRows(id) {
  if (!_SS.on || _SS.disposed || !_SS.haveR.has(id)) { _SS.st.missR++; return null; }
  let v = _ssRamGet('r|' + id);
  if (v === undefined) v = await _ssRead('r', id);
  if (v && typeof v === 'object' && Array.isArray(v.layerRows) && (Date.now() - (v.t || 0)) < _SS_MAX_AGE_MS) {
    _SS.st.hitR++;
    return { layerRows: v.layerRows, texts: v.texts || [], dataUrl: v.dataUrl };
  }
  _SS.haveR.delete(id); _SS.st.missR++;
  return null;
}
function _ssPutRows(id, rec) {
  if (!_ssStart() || _SS.disposed) return;
  // Copia ligera ahora mismo (las cadenas grandes se comparten): la escritura real espera a que la base esté abierta y, entretanto,
  // quien llamó puede seguir decorando sus filas.
  const val = { t: Date.now(), layerRows: rec.layerRows.map(x => Object.assign({}, x)), texts: (rec.texts || []).map(x => Object.assign({}, x)) };
  if (rec.dataUrl !== undefined) val.dataUrl = rec.dataUrl;
  const n = _ssSizeRows(val);
  _SS.haveR.add(id); _SS.st.putR++; _SS.st.bytesR += n;
  _ssWrite('r', id, val, n);
}
// Animaciones (data URL) bajadas de R2 en esta lectura.
async function _ssGetAnim(url) {
  if (!_SS.on || _SS.disposed || !_SS.haveA.has(url)) return null;
  let v = _ssRamGet('a|' + url);
  if (v === undefined) v = await _ssRead('a', url);
  if (v && typeof v.d === 'string' && (Date.now() - (v.t || 0)) < _SS_MAX_AGE_MS) { _SS.st.hitA++; return v.d; }
  _SS.haveA.delete(url);
  return null;
}
function _ssPutAnim(url, dataUrl) {
  if (!_ssStart() || _SS.disposed) return;
  _SS.haveA.add(url); _SS.st.putA++; _SS.st.bytesA += dataUrl.length;
  _ssWrite('a', url, { t: Date.now(), d: dataUrl }, dataUrl.length);
}

// Descarga ya hecha (data URL) del GIF de una capa — se baja en el carril de RED y se decodifica en el de CPU.
const _plGifDl = new WeakMap();

// APNG de una capa o de una línea de flujo de texto (v41.78): decodificador NATIVO del navegador (AnimNative: fuera del hilo
// principal, fotogramas por delante de la reproducción) y, si el navegador no lo tiene o algo falla, ApngDecoder (UPNG) como siempre.
// ?rdnative=0 lo desactiva (pruebas / diagnóstico).
// Imagen fija de una capa cuya animación no se puede preparar (null si tampoco carga: la capa no se pinta).
function _plPoster(src) {
  if (!src) return Promise.resolve(null);
  return new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
}
function _plApngLoad(src, delay) {
  const nat = window.AnimNative;
  if (nat && nat.supported() && _PL_QS.get('rdnative') !== '0') {
    return nat.open(src, delay).then(r => { _PL.stats.native++; return r; },
      e => { _PL.stats.nativeFail++; _PL.nativeErr = String((e && e.message) || e).slice(0, 120); return window.ApngDecoder.decode(src, delay); });
  }
  return window.ApngDecoder.decode(src, delay);
}
// Suelta los decodificadores/fotogramas nativos de las capas (y animaciones de flujo de texto) de una hoja.
function _plDisposeSeqs(panel) {
  for (const l of (panel.layers || [])) {
    if (!l) continue;
    if (l._animSeq) { try { l._animSeq.dispose(); } catch (_) {} l._animSeq = null; }
    if (Array.isArray(l.richLines)) for (const rl of l.richLines) if (rl && rl._animSeq) { try { rl._animSeq.dispose(); } catch (_) {} rl._animSeq = null; }
  }
}
// Las animaciones nativas de la hoja empiezan a sonar (llegada a ella): decodificar por delante de la reproducción.
function _plActivateSeqs(panel) {
  for (const l of (panel.layers || [])) {
    if (!l) continue;
    if (l._animSeq) l._animSeq.activate();
    if (Array.isArray(l.richLines)) for (const rl of l.richLines) if (rl && rl._animSeq) rl._animSeq.activate();
  }
}

function _plSleep(ms) { return new Promise(r => setTimeout(r, ms)); }
// Cede hasta que el navegador esté libre (requestIdleCallback; sin él, un respiro corto) — mismo patrón que _edBgIdle (editor).
function _plIdle(timeout) {
  return new Promise(res => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => res(), { timeout: timeout || 300 });
    else setTimeout(res, 30);
  });
}

// Copia estructural de datos JSON (capas/textos recién parseados). Equivale a JSON.parse(JSON.stringify(x))
// para esos datos, pero las cadenas (los dataUrl de varios MB) se COMPARTEN en vez de duplicarse y no hay
// que serializar y volver a leer decenas de MB en el hilo principal.
function _cloneJson(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) { const a = new Array(v.length); for (let i = 0; i < v.length; i++) a[i] = _cloneJson(v[i]); return a; }
  const o = {};
  for (const k in v) { if (Object.prototype.hasOwnProperty.call(v, k)) o[k] = _cloneJson(v[k]); }
  return o;
}

// Resumen de los botones «ir a hoja» de una hoja: { btn: ¿tiene alguno?, targets: [hojas a las que saltan] }.
// Es lo único que las reglas de navegación dirigida necesitan de las demás hojas (_panelHasNavButton /
// _panelIsJumpTarget) y se conserva aunque la hoja se suelte de memoria (v41.68, ver _plEvict).
function _plNavOf(layers) {
  let btn = false; const targets = [];
  for (let i = 0; i < (layers || []).length; i++) {
    const a = layers[i] && layers[i]._buttonAction;
    if (a && a.type === 'page' && !CxRead.buttonOff(layers[i], layers)) { btn = true; if (targets.indexOf(a.pageIdx) < 0) targets.push(a.pageIdx); } // v42.81: sin los de capas ocultas
  }
  return { btn, targets };
}

// v42.27 — resumen de navegación precalculado (columna panels.nav, la deja el editor al guardar la hoja): { btn, targets }
// con la forma exacta de _plNavOf. Si no está (obra guardada antes de v42.27, columna aún sin crear en la base, o hoja
// modificada por otro cliente: un disparador de la base la pone a NULL) devuelve null y la hoja se escanea como siempre.
// v42.81: los resúmenes sin marca v:2 son anteriores y pueden contar botones de capas ocultas: si dicen que hay botones,
// se usan de momento y la hoja se vuelve a escanear (old).
function _plNavFromRow(n) {
  if (!n || typeof n !== 'object' || typeof n.btn !== 'boolean' || !Array.isArray(n.targets)) return null;
  const t = [];
  for (const v of n.targets) { if (!Number.isInteger(v)) return null; if (t.indexOf(v) < 0) t.push(v); }
  if (!n.btn && t.length) return null;   // incoherente: se prefiere escanear
  return n.v >= 2 || !n.btn ? { btn: n.btn, targets: t } : { btn: n.btn, targets: t, old: true };
}
// Hoja «esqueleto» a partir de la fila de la tabla panels (aún sin capas ni textos).
function _plSkeleton(row) {
  const sk = Object.assign({}, row, { layers: [], texts: [], layerImgs: [], _row: row, _raw: null, _st: 'idle', _tries: 0, _retryAt: 0 });
  const nv = _plNavFromRow(row && row.nav);
  if (nv) { sk._nav = nv; _PL.stats.navPre++; }
  return sk;
}
// Hoja a partir de datos ya en memoria (copia offline / archivo standalone): sin red, solo falta prepararla.
function _plSkeletonFromData(p) {
  const row = {};
  for (const k of Object.keys(p)) { if (k !== 'layers' && k !== 'texts') row[k] = p[k]; }
  const layers = _cloneJson(p.layers || []);
  return Object.assign({}, row, { layers, texts: _cloneJson(p.texts || []), layerImgs: [], _row: row, _raw: null, _st: 'fetched', _tries: 0, _retryAt: 0, _nav: _plNavOf(layers) });
}
function _plAddCredits() {
  const last = RS.panels[RS.panels.length - 1];
  RS.panels.push({ id: 'credits', isCredits: true, orientation: last?.orientation || 'v', layers: [], texts: [], _st: 'ready' });
}

// Lista de hojas SIN la miniatura (data_url, cientos de KB por hoja que el lector no usa salvo en una
// hoja sin capas — esa se pide aparte, ver _plFetchRaw). Las columnas son las mismas que pide el propio
// editor al descargar una obra (downloadDraftAsEditorData); si aun así la consulta ligera falla, se
// repite con la completa de siempre.
// v42.27: pide además panels.nav (resumen de botones «ir a hoja», ver _plNavFromRow). Si la base aún no tiene esa columna (o rechaza
// la consulta) se repite sin ella y, como último recurso, con la completa de siempre; ante un fallo de red o un tiempo agotado
// se repite UNA vez la misma consulta (antes la consulta completa hacía de reintento).
async function _plFetchPanelList(sbFetch, workId) {
  const base = 'panels?work_id=eq.' + workId + '&order=panel_order.asc';
  const cols = ['id,panel_order,orientation,text_mode,nav', 'id,panel_order,orientation,text_mode', ''];
  let lv = 0, netTries = 0;
  for (;;) {
    try { return await sbFetch(base + (cols[lv] ? '&select=' + cols[lv] : '')); }
    catch (e) {
      if (/^Supabase 4\d\d$/.test(String((e && e.message) || '')) && lv < cols.length - 1) { lv++; continue; }
      if (++netTries >= 2) throw e;
    }
  }
}

// Logo e icono de la hoja de créditos (data URL, instantáneos): deben estar listos antes de llegar a ella.
async function _plPreloadBrand() {
  const load = (src, set) => new Promise(resolve => {
    const img = new Image();
    img.onload  = () => { set(img); resolve(); };
    img.onerror = () => resolve(); // no bloquear si falla
    img.src = src;
  });
  const jobs = [];
  if (typeof _LOGO_DATA_URL !== 'undefined') jobs.push(load(_LOGO_DATA_URL, i => { _logoImg = i; }));
  if (typeof _ICON_DATA_URL !== 'undefined') jobs.push(load(_ICON_DATA_URL, i => { _iconImg = i; }));
  await Promise.all(jobs);
}

// v42.27 — filas (capas + textos) de UNA hoja: de la caché de sesión si ya se bajaron en esta lectura (ver «CACHÉ DE SESIÓN DEL
// LECTOR») y, si no, de la nube —una sola petición por hoja aunque la pidan a la vez el escaneo y el planificador— guardándolas.
// Cada llamador recibe su propia copia ligera: las filas se decoran después con las descargas de animación y _plParse marca
// los textos, y eso no debe llegar a lo guardado (las cadenas grandes se comparten, no se duplican).
function _plFetchRows(panel) {
  const id = panel.id;
  let pr = _SS.inflight.get(id);
  if (!pr) {
    pr = (async () => {
      const hit = await _ssGetRows(id);
      if (hit) return hit;
      const f = RS._sbFetch;
      const [rows, texts] = await Promise.all([
        f('panel_layers?panel_id=eq.' + id + '&order=layer_order.asc&select=*'),
        f('panel_texts?panel_id=eq.'  + id + '&order=text_order.asc'),
      ]);
      await _xrResolveRows(rows);   // v42.45: capas pesadas guardadas en R2 → su texto (ver «Capas pesadas en R2»)
      const rec = { layerRows: (rows || []).slice().sort((a, b) => a.layer_order - b.layer_order), texts: texts || [] };
      _PL.stats.netRows++;
      _ssPutRows(id, rec);
      return rec;
    })();
    _SS.inflight.set(id, pr);
    const done = () => { if (_SS.inflight.get(id) === pr) _SS.inflight.delete(id); };
    pr.then(done, done);
  }
  return pr.then(r => ({ layerRows: r.layerRows.map(x => Object.assign({}, x)), texts: r.texts.map(x => Object.assign({}, x)), dataUrl: r.dataUrl }));
}

// ── Carril de RED: capas y textos de UNA hoja (+ sus APNG/GIF) ───────────────
async function _plFetchRaw(panel) {
  const f = RS._sbFetch;
  _plProg(panel, 0.02);
  const rec = await _plFetchRows(panel);
  const layerRows = rec.layerRows, texts = rec.texts;
  // Animaciones: se bajan aquí (red), en paralelo, para que el carril de CPU no se quede esperando.
  // cache:'no-store' (ver _animDownload). Un fallo aislado deja esa capa sin animación, como siempre.
  // v41.78: la barra de carga cuenta los bytes recibidos de las animaciones (0,12 → 0,55 del progreso de la hoja; sin
  // animaciones, el progreso de «datos» llega a 0,35 de golpe).
  const dl = [];
  const nDl = layerRows.filter(r => r.anim_url || r.gif_url).length;
  const P0 = nDl ? 0.12 : 0.35, P1 = nDl ? 0.55 : 0.35;
  panel._pgF = P1;
  _plProg(panel, P0);
  const pr = { got: 0, tot: 0 };
  const mkProg = () => {
    let g0 = 0, t0 = 0;
    return (g, t) => { pr.got += g - g0; g0 = g; if (t !== t0) { pr.tot += t - t0; t0 = t; } _plProg(panel, P0 + (P1 - P0) * (pr.tot ? Math.min(0.97, pr.got / pr.tot) : 0)); };
  };
  for (const r of layerRows) {
    if (r.anim_url) dl.push(_animDownload(r.anim_url, mkProg()).then(d => { if (d) r._apngDl = d; }, () => {}));
    if (r.gif_url)  dl.push(_animDownload(r.gif_url,  mkProg()).then(d => { if (d) r._gifDl = d; }, () => {}));
  }
  if (dl.length) await Promise.all(dl);
  _plProg(panel, P1);
  // Hoja sin capas: se dibuja su miniatura (data_url), como siempre — única razón de pedirla. v42.27: también se guarda en la
  // caché de sesión (al soltar la hoja se borra de _row.data_url y no hay que pedirla de nuevo).
  if (!layerRows.length && panel._row.data_url === undefined) {
    if (rec.dataUrl !== undefined) panel._row.data_url = rec.dataUrl;
    else {
      const d = await f('panels?id=eq.' + panel.id + '&select=data_url');
      panel._row.data_url = (d && d[0] && d[0].data_url) || null;
      _ssPutRows(panel.id, { layerRows: [], texts: texts, dataUrl: panel._row.data_url });
    }
    panel.data_url = panel._row.data_url;
  }
  panel._raw = { layerRows, texts: texts || [] };
}

// ── Carril de CPU ─────────────────────────────────────────────────────────────
function _plIsCurrent(panel) { return RS.panels[RS.idx] === panel; }

// Motivo por el que NO conviene hacer trabajo pesado en segundo plano ahora (null = vía libre).
function _plBusy() {
  if (_PL.forceAll) return null;
  if (document.hidden) return 'hidden';
  // La hoja que se está viendo aún no está lista: toda la capacidad es para ella.
  const cur = RS.panels[RS.idx];
  if (cur && !cur.isCredits && cur._st !== 'ready') return 'current';
  const t = performance.now();
  if (_PL.ptrDown > 0) {
    if (t - _PL.lastInput > 8000) _PL.ptrDown = 0; // seguro por si se perdió un «up»
    else return 'pointer';
  }
  if (t - _PL.lastInput < 220) return 'cooldown';
  if (t < _PL.scrollUntil) return 'scroll';
  if (RS.fadeRaf) return 'fade';
  if (_rzPinch) return 'pinch';
  try {
    if (navigator.scheduling && navigator.scheduling.isInputPending && navigator.scheduling.isInputPending({ includeContinuous: true })) return 'input';
  } catch (_) {}
  return null;
}
function _plNotePause(why) { _PL.stats.paused[why] = (_PL.stats.paused[why] || 0) + 1; }

// Espera un momento sin interacción y con el navegador libre (trabajo de fondo que no es de la hoja actual).
// stillWanted() → false cancela la espera (devuelve false).
async function _plWaitQuiet(stillWanted) {
  for (;;) {
    if (!stillWanted()) return false;
    const why = _plBusy();
    if (!why) {
      await _plIdle(300);
      if (!stillWanted()) return false;
      if (!_plBusy()) return true;
      continue;
    }
    _plNotePause(why);
    await _plSleep(why === 'hidden' ? 400 : 60);
  }
}

// Punto de cesión entre trozos de trabajo síncrono de CPU. La hoja que se está viendo solo hace un
// respiro corto (la pantalla de carga y los gestos siguen vivos); las de segundo plano trabajan en
// trozos de ≈8 ms y, entre trozos, esperan a que no haya interacción y a un hueco del navegador.
let _plSliceT0 = 0;
// v41.78 — hojas de la ventana fija (la actual y sus contiguas): el lector no puede pasar a ellas hasta que estén listas, así que
// no esperan a que haya calma —trabajan en trozos de ≈12 ms cediendo el hilo entre trozo y trozo— igual que la hoja actual.
function _plIsPinned(panel) {
  const i = RS.panels.indexOf(panel);
  return i >= 0 && Math.abs(i - (RS.idx || 0)) <= 1;
}
async function _plStep(panel) {
  const t = performance.now();
  if (_plIsCurrent(panel) || panel._turbo || _plIsPinned(panel)) {   // _turbo: hoja «de usar y tirar» de la descarga offline (_plCollectOne), sin esperas
    if (t - _plSliceT0 > 12) { await _plSleep(0); _plSliceT0 = performance.now(); }
    return;
  }
  if (t - _plSliceT0 < 8 && !_plBusy()) return;
  // Si el usuario llega a esta hoja mientras espera, sigue sin pausas.
  await _plWaitQuiet(() => !_plIsCurrent(panel));
  _plSliceT0 = performance.now();
}

// Descomprime y parsea las capas de la hoja, asocia sus textos y guarda la copia LIMPIA para la descarga
// offline (antes de que la decodificación añada estado de ejecución a las capas — ver loadWork antes de v41.52).
async function _plParse(panel, pi) {
  const raw = panel._raw;
  const layers = [];
  const F = panel._pgF || 0.35, nRows = raw.layerRows.length || 1;
  let kRow = 0;
  for (const r of raw.layerRows) {
    try {
      const l = JSON.parse(await _czDecompress(r.layer_data));
      if (l) {
        if (l.type === 'gif' && r.gif_url) { l._gifUrl = r.gif_url; if (r._gifDl) _plGifDl.set(l, r._gifDl); }
        if (l.type === 'image' && r._apngDl) l._apngSrc = r._apngDl;
        layers.push(l);
      }
    } catch (e) { /* capa ilegible: se omite, como siempre */ }
    _plProg(panel, F + 0.15 * (++kRow / nRows));
    await _plStep(panel);
  }
  // Textos para la lógica sequential
  // v42.81: sin las filas de capas ocultas (las obras guardadas antes las traen), también antes de asociarlas.
  const panelTexts = CxRead.visibleTexts((raw.texts || []).slice().sort((a, b) => (a.text_order || 0) - (b.text_order || 0)), layers);
  // Asociar panel_texts con sus panel_layers correspondientes.
  // panel_layers incluye bubbles sin texto; panel_texts solo incluye los que tienen texto.
  // Usar _hasText para sincronizar correctamente.
  const bubbleLayers = layers.filter(l => l.type === 'bubble' || l.type === 'text');
  const bubbleLayersWithText = bubbleLayers.filter(l => l._hasText !== false && !l.hidden); // mismo criterio que _bindTexts
  panelTexts.forEach((t, i) => {
    const bl = bubbleLayersWithText[i];
    if (bl && bl.renderDataUrl) t._hasRenderLayer = true;
  });
  RS._sourcePanels[pi] = Object.assign({}, panel._row, { layers: _cloneJson(layers), texts: _cloneJson(panelTexts) });
  panel.layers = layers;
  panel.texts  = panelTexts;
}

// Decodifica las imágenes/GIF/APNG de la hoja (RS.panels[i].layerImgs[j] = Image | canvas | null) —
// el cuerpo por hoja de lo que antes hacía preloadImages() para todas a la vez (hasta v41.51).
async function _plDecode(panel) {
  const _decodeOne = layer => {
    // GIF: descargar de Storage y decodificar frames (antes de comprobar src)
    if (layer.type === 'gif') {
      if (!layer._gifUrl) return Promise.resolve(null);
      // Ya descargado en el carril de red; si aquella descarga falló, se intenta aquí como siempre.
      // cache:'no-store' — mismo motivo que _animDownload.
      // v42.27: por _animDownload, que usa la caché de sesión (null si la descarga falla → decode(null) falla y se cae al catch).
      const _pre = _plGifDl.get(layer);
      const _dataP = _pre ? Promise.resolve(_pre) : _animDownload(layer._gifUrl);
      return _dataP
        .then(dataUrl => window.GifDecoder ? window.GifDecoder.decode(dataUrl) : null)
        .then(decoded => {
          _plGifDl.delete(layer);
          if (!decoded || !decoded.frames.length) return null;
          // Crear canvas offscreen con el primer frame
          const oc = document.createElement('canvas');
          oc.width = decoded.width; oc.height = decoded.height;
          oc.getContext('2d').putImageData(decoded.frames[0].imageData, 0, 0);
          // Guardar todos los frames para animación
          layer._gifFrames = decoded.frames;
          layer._gifIdx    = 0;
          layer._gifOc     = oc;
          layer._gifReady  = true;
          return oc; // devolver el canvas como 'img' para layerImgs[j]
        })
        .catch(() => null);
    }
    // v41.64 — animación «por instrucciones» (ver AnimProc): no hay fotogramas guardados que bajar ni decodificar;
    // los objetos se decodifican UNA vez y cada fotograma se pinta al reproducirlo a partir de las transformaciones.
    if (layer._gcpProc && window.AnimProc && AnimProc.isProc(layer)) {
      const _pTotal = AnimProc.totalFrames(layer._gcpFramesData);
      const _pUni   = layer._gcpFrameDelay || 100;
      // Mismo retardo por fotograma que el editor: uniforme, o por fotograma con las pausas de la Matriz (botón T).
      const _pDelay = (layer._gcpFrameHolds && layer._gcpFrameHolds.length)
        ? Array.from({ length: _pTotal }, (_, fi) => layer._gcpFrameHolds[fi] || _pUni)
        : _pUni;
      return AnimProc.load(layer, _pDelay)
        .then(function(result) {
          layer._animFrames    = result.frames;
          // v42.56: la fuente de fotogramas y la hoja dueña (grupo de su caché de desenfoques): el precalentado y la suelta de memoria las usan.
          // Las hojas «de usar y tirar» de la descarga offline no dejan nada retenido: sin grupo, lo suyo caduca solo.
          if (result.proc) { layer._animProc = result.proc; result.proc.group = panel._turbo ? null : _rGrpOf(panel); }
          layer._animIdx       = 0;
          layer._animLastTick  = 0;
          layer._animPlayCount = 0;
          layer._animOc        = document.createElement('canvas');
          layer._animOc.width  = result.width;
          layer._animOc.height = result.height;
          AnimProc.blit(result.frames[0], layer._animOc);
          layer._animReady     = true;
          return layer._animOc;
        }).catch(function(e) {
          console.warn('AnimProc error:', e);
          // Sin poder pintar por instrucciones: se enseña el póster estático (layer.src), como una imagen normal.
          return layer.src ? new Promise(function(res) {
            const im = new Image();
            im.onload  = function() { res(im); };
            im.onerror = function() { res(null); };
            im.src = layer.src;
          }) : null;
        });
    }
    // APNG: decodificador nativo del navegador (AnimNative, v41.78) o, si no hay / falla, ApngDecoder (UPNG) como siempre
    if (layer._apngSrc && window.ApngDecoder) {
      return _plApngLoad(layer._apngSrc, layer._gcpFrameDelay || 100)
        .then(function(result) {
          layer._animFrames    = result.frames;
          layer._animSeq       = result.seq || null;
          layer._animIdx       = 0;
          layer._animLastTick  = 0;
          layer._animPlayCount = 0;
          layer._animOc        = document.createElement('canvas');
          layer._animOc.width  = result.width;
          layer._animOc.height = result.height;
          AnimProc.blit(result.frames[0], layer._animOc);   // putImageData (UPNG) o drawImage (nativo): mismo píxel
          layer._animReady     = true;
          return layer._animOc;
        }).catch(function() { return _plPoster(layer.src); });
    }

    // Si tiene renderDataUrl (bitmap prerenderizado), cargarlo
    const src = layer.renderDataUrl || layer.src || layer.dataUrl;
    if (!src) return Promise.resolve(null);
    const needsImg = layer.renderDataUrl ||
      layer.type === 'image' || layer.type === 'draw' || layer.type === 'stroke' ||
      layer.type === 'line' || layer.type === 'shape' || layer.type === 'fill' ||
      layer.type === 'pencil' || layer.type === 'watercolor'||layer.type==='oil';
    if (!needsImg) return Promise.resolve(null);
    return new Promise(resolve => {
      const img = new Image();
      // v41.78: la hoja pasa a «lista» con sus imágenes YA decodificadas (img.decode(), fuera del hilo principal), no a medias: antes
      // el primer dibujado de cada hoja las decodificaba de forma síncrona en pleno gesto (dos fotogramas de 5 MB por foto).
      img.onload  = () => { if (typeof img.decode === 'function') img.decode().then(() => resolve(img), () => resolve(img)); else resolve(img); };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  };
  const _nDec = (panel.layers || []).length || 1, _pF = panel._pgF || 0.35; let _kDec = 0;
  panel.layerImgs = await Promise.all((panel.layers || []).map(layer => Promise.resolve(_decodeOne(layer)).then(v => {
    _plProg(panel, _pF + 0.15 + (0.95 - _pF - 0.15) * (++_kDec / _nDec));   // barra de carga (v41.78)
    return v;
  })));
  // (renderDataUrl de bubbles se carga via panel.layers en el paso anterior)

  // Cachear referencia de imagen en capas botón para alpha hit testing en trayectorias
  (panel.layers || []).forEach((layer, j) => {
    if (layer._buttonAction && panel.layerImgs[j]) layer._btnHitImg = panel.layerImgs[j];
  });

  // Imágenes insertadas en el flujo de texto (hoja de texto, richLines) de las capas de texto de esta
  // hoja — ver _tdImgCache más arriba. Deduplicadas (un mismo objeto de biblioteca puede insertarse
  // varias veces) y sin repetir las que ya están en la caché global (de esta u otra hoja).
  const _richImgSrcs = new Set();
  (panel.layers || []).forEach(layer => {
    if (!Array.isArray(layer.richLines)) return;
    layer.richLines.forEach(line => {
      if (line.kind === 'image' && line.src && !_tdImgCache[line.src]) _richImgSrcs.add(line.src);
    });
  });
  if (_richImgSrcs.size) {
    await Promise.all(Array.from(_richImgSrcs).map(src => new Promise(resolve => {
      const img = new Image();
      img.onload  = () => { _tdImgCache[src] = img; resolve(); };
      img.onerror = () => resolve(); // fallo aislado: esa imagen no se dibuja, el resto del documento sigue
      img.src = src;
    })));
  }

  // Animaciones insertadas DENTRO de un flujo de texto (gifUrl en cada línea de richLines — ver
  // _tdInsertGif en editor-textdoc.js y la subida del binario en supabase-client.js).
  // Petición explícita de Alberto: deben reproducirse con el mismo comportamiento que cualquier otra
  // animación (fundido, repeticiones, parada, reinicio) — por eso se decodifican con la nomenclatura
  // _anim* (no _gif*), para que _animTickOne (extraída más arriba, misma función que usan las capas de
  // nivel superior) las anime tal cual, sin ninguna versión reducida aparte. No se deduplica por URL a
  // propósito (a diferencia de las imágenes estáticas de arriba): cada inserción anima de forma
  // independiente, más simple y sin compartir estado entre ellas.
  const _richAnimLines = [];
  (panel.layers || []).forEach(layer => {
    if (!Array.isArray(layer.richLines)) return;
    layer.richLines.forEach(line => {
      if (line.kind === 'image' && line.gifUrl) _richAnimLines.push(line);
    });
  });
  if (_richAnimLines.length && window.GifDecoder) {
    await Promise.all(_richAnimLines.map(line => _animDownload(line.gifUrl)   // v42.27: con caché de sesión (ver _animDownload)
      .then(dataUrl => { if (!dataUrl) throw new Error('anim'); return window.GifDecoder.decode(dataUrl); })
      .then(decoded => {
        if (!decoded || !decoded.frames.length) return;
        const oc = document.createElement('canvas');
        oc.width = decoded.width; oc.height = decoded.height;
        oc.getContext('2d').putImageData(decoded.frames[0].imageData, 0, 0);
        line._animFrames   = decoded.frames;
        line._animIdx      = 0;
        line._animOc       = oc;
        line._animReady    = true;
        line._animLastTick = Date.now(); // empieza a reproducirse de inmediato, sin retardo de inicio
      })
      .catch(() => {}) // fallo aislado: esa animación se queda sin decodificar, se dibuja su src estático si lo hay
    ));
  }

  // Mismo mecanismo, para animaciones APNG/GCP insertadas en un flujo de texto (animUrl en vez de
  // gifUrl — ver _tdInsertFromBib en editor-textdoc.js). Único decodificador distinto (ApngDecoder,
  // con el retardo explícito: a diferencia de un GIF real, un APNG/frames sueltos de GCP no traen el
  // delay embebido de la misma forma) — el resto (_animFrames/_animOc/_animReady/_animTickOne) es
  // exactamente el mismo camino, así que las opciones GCP (repetición, parada, fundido, ya presentes
  // en la propia línea como _gcpStopAtEnd etc., ver editor-textdoc.js) se respetan sin ningún código
  // adicional.
  const _richApngLines = [];
  (panel.layers || []).forEach(layer => {
    if (!Array.isArray(layer.richLines)) return;
    layer.richLines.forEach(line => {
      if (line.kind === 'image' && line.animUrl) _richApngLines.push(line);
    });
  });
  if (_richApngLines.length && window.ApngDecoder) {
    await Promise.all(_richApngLines.map(line => _animDownload(line.animUrl)   // v42.27: con caché de sesión (ver _animDownload)
      .then(dataUrl => { if (!dataUrl) throw new Error('anim'); return _plApngLoad(dataUrl, line._gcpFrameDelay || 100); })
      .then(decoded => {
        if (!decoded || !decoded.frames.length) return;
        const oc = document.createElement('canvas');
        oc.width = decoded.width; oc.height = decoded.height;
        AnimProc.blit(decoded.frames[0], oc);
        line._animFrames   = decoded.frames;
        line._animSeq      = decoded.seq || null;
        line._animIdx      = 0;
        line._animOc       = oc;
        line._animReady    = true;
        line._animLastTick = Date.now();
      })
      .catch(() => {}) // fallo aislado: esa animación se queda sin decodificar, se dibuja su src estático si lo hay
    ));
  }

  // Fallback: si la hoja no tiene capas, precargar data_url como antes
  if (!panel.layers || !panel.layers.length) {
    if (panel.data_url) {
      const img = new Image();
      img.src = panel.data_url;
      panel.layerImgs = [img];
      panel.layers    = [{ type: 'image', src: panel.data_url, x:0.5, y:0.5, width:1, height:1 }];
    } else {
      panel.layerImgs = [];
    }
  }
}

// Parte de CPU de la preparación de una hoja descargada: parsear → decodificar.
async function _plPrepareData(panel) {
  const pi = RS.panels.indexOf(panel);
  _plDisposeSeqs(panel); // v41.78: un intento anterior fallido a medias no deja decodificadores nativos huérfanos
  if (panel._raw) await _plParse(panel, pi);
  panel.texts = CxRead.visibleTexts(panel.texts, panel.layers); // v42.81: los textos de capas ocultas no se leen
  panel._nav = _plNavOf(panel.layers); // v41.68: se conserva aunque la hoja se suelte de memoria
  await _plDecode(panel);
  panel._raw = null;
  panel._w = _plWeigh(panel);          // v41.68: lo que pesa en memoria, para el tope de la ventana (_plKeepSet)
}
// Fuentes de ESTA hoja (antes se pedían las de toda la obra de una vez) — misma razón que _ensureFontsLoaded.
// Es espera de red/del navegador, no de CPU: se hace fuera del carril de CPU para no frenar a la hoja siguiente.
async function _plFonts(panel) {
  try { await _ensureFontsLoaded([panel]); } catch (_) {}
}

// ══════════════════════════════════════════════════════════════════════════
// DESENFOQUE LISTO ANTES DE VER LA HOJA (v42.56)
//
// Alberto: «El desenfoque sigue ralentizando mucho las animaciones, hay que hacer que igual que se carga cada hoja y sus adyacentes
// completamente antes de que se pueda acceder a ellas, el desenfoque, si lo hay, debe estar listo antes de que se visualice la hoja,
// aunque se tarde algo más en cargar».
// Hasta v42.55 el desenfoque se calculaba al pintar (la caché de js/defocus.js se llenaba con el uso): la primera vuelta de cada
// animación, cada fotograma nuevo de un GIF o de un enfoque que cambia (animación por instrucciones con «rack focus»), cada fundido…
// pagaban el filtro en pleno fotograma. AHORA, antes de marcar una hoja como «lista» —la actual y sus contiguas, a las que el lector no
// puede pasar hasta entonces (ver _plGateClosed)—, se deja preparada esa caché con TODO lo desenfocado que se va a ver:
//   · capas con desenfoque (imagen, trazo, relleno, forma, línea…) y bocadillos / textos que no se mueven;
//   · cada fotograma de los GIF / animaciones con desenfoque en la capa;
//   · el desenfoque de cada objeto en cada fotograma de las animaciones por instrucciones (AnimProc), cambie o no de un fotograma a otro.
// No se pinta nada: CxDefocus.warm() solo construye los bitmaps (a menor resolución, con el tope de memoria del dispositivo; ver
// js/defocus.js) sobre un contexto de mentira con la MISMA escala que tendrá el lienzo de la hoja. El trabajo se reparte en trozos de
// ≈12 ms (_plStep: la hoja actual y las contiguas no esperan a que haya calma; las demás, sí) y no pasa de _RW.capMs por hoja: lo que no
// llegue se desenfoca al pintar, como en v42.55. Una hoja sin desenfoque no paga nada. ?rdwarm=0 lo desactiva (A/B y diagnóstico).
// Al ocultarse la página la caché se vacía (memoria en móviles): al volver se rehace para la hoja actual y sus contiguas (_plWarmWindow).
// ══════════════════════════════════════════════════════════════════════════
const _RW = { capMs: 6000, maxFrames: 240 };   // tiempo máximo por hoja · fotogramas como máximo por animación (= entradas por capa de la caché)

// ¿Hay algo desenfocado que merezca precalentar? Barato: se mira antes de reservar nada.
function _plWarmNeeded(panel) {
  for (const l of (panel.layers || [])) {
    if (!l || l.hidden) continue;
    if (_rDf(l) > 0) return true;
    if (l._animProc && l._animProc.hasDf && l._animProc.hasDf()) return true;
  }
  return false;
}
// Lienzo con el que se verá la hoja pi (tamaño en píxeles y escala del contexto, que forma parte de la firma de la caché).
function _rWarmGeom(panel, pi) {
  const { pw, ph } = _panelDims(pi);
  let cssW = 0;
  if (RS._scroll && panel._scrollCtx && panel._scrollCtx.canvas) cssW = parseFloat(panel._scrollCtx.canvas.style.width) || 0;
  else cssW = _rDisplayDims(pi).dw;
  const b = _rBacking(pi, cssW, true);
  return { pw, ph, w: b.w, h: b.h, kx: b.kx, ky: b.ky };
}
async function _plWarmBlur(panel) {
  const D = window.CxDefocus;
  if (!D || !D.warm || !D.warmCtx || panel._turbo || panel.isCredits || panel._warming || _PL_QS.get('rdwarm') === '0' || document.hidden) return;
  const cleanups = [];
  try {
    if (!_plWarmNeeded(panel)) return;
    const pi = RS.panels.indexOf(panel);
    if (pi < 0) return;
    panel._warming = true;
    const layers = panel.layers || [], texts = panel.texts || [];
    const g = _rWarmGeom(panel, pi);
    const stub = D.warmCtx(g.w, g.h, g.kx, g.ky);
    const kit = _rLayerKit(panel, g.pw, g.ph);
    const jobs = [];
    // GIF / animación con desenfoque en la propia capa: un trabajo por fotograma. Se pinta cada fotograma en un lienzo PROPIO que, solo
    // durante ese trabajo (síncrono), ocupa el lugar del de la capa: el reloj de animaciones no llega a ver nunca un estado a medias.
    const frameJobs = (layer, j, df) => {
      const gif = layer.type === 'gif' && layer._gifReady && layer._gifFrames && layer._gifOc;
      const anim = !gif && layer.type === 'image' && layer._animReady && layer._animFrames && layer._animOc && !layer._animSeq;
      if (!gif && !anim) return null;
      const fr = gif ? layer._gifFrames : layer._animFrames, ocK = gif ? '_gifOc' : '_animOc', ixK = gif ? '_gifIdx' : '_animIdx';
      const n = Math.min(fr.length, _RW.maxFrames);
      if (n < 2) return null;
      let tmp = null;
      cleanups.push(() => { if (tmp) { tmp.width = 0; tmp.height = 0; tmp = null; } });
      const out = [];
      for (let k = 0; k < n; k++) out.push(() => {
        const oc0 = layer[ocK], i0 = layer[ixK];
        if (!tmp) { tmp = document.createElement('canvas'); tmp.width = oc0.width; tmp.height = oc0.height; }
        if (gif) tmp.getContext('2d').putImageData(fr[k].imageData, 0, 0); else AnimProc.blit(fr[k], tmp);
        layer[ocK] = tmp; layer[ixK] = k;
        try { D.warm(() => kit.run(stub, layer, j, df)); }
        finally { layer[ocK] = oc0; layer[ixK] = i0; }
      });
      return out;
    };
    layers.forEach((layer, j) => {
      if (!layer || layer.hidden) return;
      // 1) animación por instrucciones: el desenfoque de cada OBJETO en cada fotograma (cambie o no de uno a otro)
      const pr = layer._animProc;
      if (pr && pr.hasDf && pr.hasDf()) {
        const n = Math.min(pr.total || 0, _RW.maxFrames);
        for (let i = 0; i < n; i++) jobs.push(() => pr.warm(i, i + 1));
      }
      // 2) el desenfoque de la capa entera
      const df = _rDf(layer);
      if (!(df > 0) || layer.type === 'bubble' || layer.type === 'text') return;
      const fj = frameJobs(layer, j, df);
      if (fj) fj.forEach(f => jobs.push(f));
      else jobs.push(() => D.warm(() => kit.run(stub, layer, j, df)));
    });
    // 3) bocadillos y textos con desenfoque que no se mueven (revelados con el texto secuencial: se dejan todos preparados)
    if (texts.length) {
      _bindTexts(panel, panel.layerImgs);
      const grp = _rGrpOf(panel);
      texts.forEach(t => {
        const u = (t._bubbleLayer && Array.isArray(t._bubbleLayer.richLines) && t._bubbleLayer.richLines.length) ? t._bubbleLayer : t;   // como _pick
        const df = _rDf(u._bubbleLayer || u);
        if (!(df > 0)) return;
        const cache = _bubbleDfCache(u, g.pw, g.ph, 1, grp, true);
        if (!cache) return;
        jobs.push(() => D.warm(() => {
          const bounds = _rBubbleBounds(u, g.pw, g.ph);       // v42.57: la misma caja que usa _drawBubble (la entrada solo cubre esa zona)
          D.run(stub, df, c => _drawBubbleImpl(c, u, g.pw, g.ph, 1), bounds ? { union: true, bounds, cache } : { union: true, cache });
        }));
      });
    }
    if (!jobs.length) return;
    const t0 = performance.now(), n = jobs.length;
    let done = 0;
    for (const job of jobs) {
      if (panel.layers !== layers || (panel._st !== 'preparing' && panel._st !== 'ready') || document.hidden) break;
      if (performance.now() - t0 > _RW.capMs) { _PL.stats.warmCut++; break; }
      try { job(); } catch (e) { /* un fallo aislado no impide ver la hoja: se desenfocará al pintar, como siempre */ }
      done++;
      if ((done & 7) === 0) _plProg(panel, 0.95 + 0.04 * done / n);
      await _plStep(panel);
    }
    _PL.stats.warmed++; _PL.stats.warmJobs += done; _PL.stats.warmMs += performance.now() - t0;
  } catch (e) {
    console.warn('[reader] precalentado del desenfoque:', e);
  } finally {
    for (const f of cleanups) { try { f(); } catch (_) {} }
    panel._warming = false;
  }
}
// Tras volver a la página (la caché se vació al ocultarla): se rehace la de la hoja actual y la de sus contiguas, ya listas.
function _plWarmWindow() {
  if (!window.CxDefocus || !CxDefocus.warm) return;
  const cur = _plCursor();
  for (const i of [cur, cur + 1, cur - 1]) {
    const p = RS.panels[i];
    if (p && !p.isCredits && p._st === 'ready') _plWarmBlur(p).catch(() => {});
  }
}

// Carga una hoja «ya», sin planificador y con un reintento (la hoja 1 antes de abrir el lector, y todas
// las de una copia offline). Si falla, la excepción sube a loadWork/loadDraft, que recurren a la copia
// offline si la hay. onStage('fetched'|'decoded') alimenta la barra de progreso de la pantalla de carga.
async function _plLoadNow(panel, onStage) {
  const stage = n => { try { if (onStage) onStage(n); } catch (_) {} };
  for (let k = 0; ; k++) {
    try {
      if (panel._st === 'idle' || panel._st === 'fetching') { panel._st = 'fetching'; await _plFetchRaw(panel); panel._st = 'fetched'; }
      stage('fetched');
      panel._st = 'preparing';
      await _plPrepareData(panel);
      stage('decoded');
      await _plFonts(panel);
      await _plWarmBlur(panel);   // v42.56: el desenfoque, listo antes de que la hoja se vea
      panel._st = 'ready';
      return;
    } catch (e) {
      panel._st = panel._raw ? 'fetched' : 'idle';
      if (k >= 1) throw e;
      await _plSleep(700);
    }
  }
}

// ── Planificador ──────────────────────────────────────────────────────────────
function _plCursor() { return Math.max(0, Math.min(RS.panels.length - 1, RS.idx || 0)); }
// Prioridad de la hoja i (menor = antes): las de delante primero; las de detrás cuestan algo más.
// v41.78: la anterior (d = -1) va justo detrás de la siguiente y por delante de las extra de delante (antes iba después de la d+2).
function _plKey(i) { const d = i - _plCursor(); return d >= 0 ? d : (d === -1 ? 1.5 : (-d) * 1.6 + 0.5); }
function _plBest(state) {
  let best = null, bk = Infinity;
  const now = Date.now();
  const keep = _PL.keep; // v41.68: solo se traen hojas de la ventana de memoria (null = todas)
  for (let i = 0; i < RS.panels.length; i++) {
    const p = RS.panels[i];
    if (p.isCredits || p._st !== state || p._retryAt > now) continue;
    if (keep && !keep.has(i)) continue;
    const k = _plKey(i);
    if (k < bk) { bk = k; best = p; }
  }
  return best;
}
function _plCount(state) { let n = 0; for (const p of RS.panels) if (!p.isCredits && p._st === state) n++; return n; }

// ══════════════════════════════════════════════════════════════════════════
// VENTANA DE MEMORIA (v41.68)
//
// Alberto (Android): «cuando llevo un rato viendo la misma hoja en el reader, da un error en Chrome "se ha producido
// un error al mostrar esta web" y sale del reader. Me pasa en android, no en PC». Ese aviso es el cierre del proceso
// de la página por falta de memoria (no un error de JavaScript). Hasta v41.67 el segundo plano acababa teniendo
// decodificadas TODAS las hojas a la vez —cadenas data-URL de las capas, los <img> que las decodifican (Blink guarda
// además otras copias de cada URL), los fotogramas de cada GIF/APNG, la copia limpia para la descarga offline…— y
// nada se soltaba jamás, así que la memoria solo podía crecer hasta que el móvil mataba el proceso. En un PC sobra
// memoria y no se nota. (Medido en el banco de pruebas con la memoria acotada, v41.67: una obra de 34 hojas llegaba a
// ≈550 MB y el proceso moría nada más acabar de cargarla.)
//
// AHORA solo permanecen en memoria la hoja actual y sus vecinas: hasta _plLimits().ahead hojas por delante y
// .behind por detrás (con preferencia hacia delante, el mismo orden que _plKey), dentro de un tope de bytes que depende
// de la memoria del dispositivo (navigator.deviceMemory). Las demás se sueltan (_plEvict) y, si el lector vuelve a ellas,
// se cargan otra vez igual que la primera (con su aviso «Cargando hoja N…»). De cada hoja soltada se conserva un
// resumen de sus botones «ir a hoja» (panel._nav) y las reglas de navegación dirigida (_panelHasNavButton /
// _panelIsJumpTarget) siguen viendo TODA la obra: las hojas lejanas se escanean una a una solo para eso (_plStartScan).
// La descarga offline ya no necesita tenerlo todo cargado a la vez (_plCollectSources).
// ══════════════════════════════════════════════════════════════════════════
function _plWinActive() { return !_PL.forceAll && _PL_QS.get('rdwin') !== 'all'; }

function _plLimits() {
  const dm = Number(navigator.deviceMemory) || 0; // GB (0.25–8); Safari y Firefox no lo exponen
  const q = k => { const s = _PL_QS.get(k); const v = (s == null || s === '') ? NaN : parseFloat(s); return (isFinite(v) && v >= 0) ? v : null; };
  let ahead  = q('rdahead');  if (ahead  == null) ahead  = (dm && dm <= 1) ? 2 : (dm && dm <= 2) ? 3 : 4;
  let behind = q('rdbehind'); if (behind == null) behind = (dm && dm <= 2) ? 1 : 2;
  let mb     = q('rdmem');    if (mb     == null) mb     = dm ? Math.max(48, Math.min(256, dm * 40)) : 120;
  // Con la pestaña oculta (otra app delante) se queda lo mínimo: un proceso ligero tiene menos posibilidades de que Android lo mate.
  // v41.78: lo mínimo es la ventana fija —la actual, la anterior y la siguiente—, que no se suelta nunca (ver _plPinned).
  if (document.hidden) { ahead = Math.min(ahead, 1); behind = Math.min(behind, 1); }
  return { ahead, behind, bytes: mb * 1048576 };
}

// Estimación (en bytes) de lo que ocupa una hoja preparada: cadenas grandes de sus capas (data URLs; Blink las copia
// al decodificarlas), píxeles de sus imágenes y los fotogramas de sus GIF/APNG.
function _plWeigh(panel) {
  let str = 0, px = 0;
  const walk = (v, d) => {
    if (typeof v === 'string') { if (v.length > 256) str += v.length; return; }
    if (v === null || typeof v !== 'object' || d > 8) return;
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) walk(v[i], d + 1); return; }
    const pr = Object.getPrototypeOf(v);
    if (pr !== Object.prototype && pr !== null) return; // ImageData, <img>, canvas, arrays tipados…: se cuentan aparte
    for (const k in v) walk(v[k], d + 1);
  };
  // v41.78: los fotogramas «perezosos» (por instrucciones —AnimProc— o nativos —AnimNative—) se pintan al pedirlos: preguntarles
  // por «imageData» los pintaba TODOS solo para pesarlos. Los nativos pesan lo que guardan de forma permanente (el fotograma 0);
  // los de instrucciones no guardan píxeles.
  const frameBytes = fr => {
    let b = 0;
    if (Array.isArray(fr)) for (const f of fr) {
      if (!f) continue;
      if (typeof f.paint === 'function') b += (typeof f.bytes === 'number') ? f.bytes : 0;
      else if (f.imageData && f.imageData.data) b += f.imageData.data.length;
    }
    return b;
  };
  for (const l of (panel.layers || [])) {
    if (!l) continue;
    walk(l, 0);
    px += frameBytes(l._gifFrames) + frameBytes(l._animFrames);
    if (Array.isArray(l.richLines)) for (const rl of l.richLines) if (rl) px += frameBytes(rl._animFrames);
  }
  for (const im of (panel.layerImgs || [])) {
    if (!im) continue;
    px += ((im.naturalWidth || im.width || 0) * (im.naturalHeight || im.height || 0)) * 4;
  }
  return str * 2 + px;
}

// VENTANA FIJA (v41.78) — Alberto: «La hoja vigente, su hoja anterior y la posterior siempre deben estar listas y no borrarse de la
// memoria cuando se acceda a una hoja». Hasta v41.77 la anterior y la siguiente solo se conservaban "si cabían" en el tope de bytes
// (y el recorrido por candidatos se cortaba en la primera que no cabía, así que con hojas pesadas la ANTERIOR se soltaba aunque
// fuera la siguiente a la que se podía volver: al retroceder había que cargarla otra vez). Ahora estas tres se fijan SIEMPRE,
// pesen lo que pesen (y el tope de bytes solo limita lo que se guarda además de ellas). Las contiguas «listas» son baratas aunque
// lleven animaciones: solo guardan el fotograma 0 de cada una (ver AnimNative) y NO se reproducen mientras no se ven.
// ?rdahead=0 / ?rdbehind=0 (pruebas) siguen pudiendo quitar la contigua de ese lado.
function _plPinned() {
  const cur = _plCursor(), L = _plLimits(), s = new Set();
  const add = i => { const p = RS.panels[i]; if (p && !p.isCredits) s.add(i); };
  add(cur);
  if (L.ahead >= 1) add(cur + 1);
  if (L.behind >= 1) add(cur - 1);
  return s;
}

// Hojas que pueden estar en memoria ahora: la ventana fija (_plPinned) y, además, por orden de prioridad (_plKey), las que
// quepan en la ventana y en el tope de bytes.
function _plKeepSet() {
  const cur = _plCursor(), L = _plLimits(), keep = _plPinned();
  keep.add(cur);
  const cand = [];
  for (let i = 0; i < RS.panels.length; i++) {
    if (RS.panels[i].isCredits || keep.has(i)) continue;
    const d = i - cur;
    if (d > L.ahead || -d > L.behind) continue;
    cand.push(i);
  }
  cand.sort((a, b) => _plKey(a) - _plKey(b));
  // Lo que pesa una hoja aún no cargada se estima con la media de las que ya lo están.
  let sum = 0, nW = 0;
  for (const p of RS.panels) { if (!p.isCredits && p._st === 'ready' && p._w) { sum += p._w; nW++; } }
  const avg = nW ? sum / nW : 0;
  const wOf = i => { const p = RS.panels[i]; return (p._st === 'ready' && p._w) ? p._w : avg; };
  let bytes = 0;
  keep.forEach(i => { if (RS.panels[i] && !RS.panels[i].isCredits) bytes += wOf(i); });
  for (const i of cand) {
    const w = wOf(i);
    if (bytes + w > L.bytes) break;   // las extra se cortan en la primera que no cabe (así no quedan huecos en medio de la ventana)
    keep.add(i); bytes += w;
  }
  return keep;
}

// ── Bloqueo de paso (v41.78) ───────────────────────────────────────────────────
// Alberto: «no permitirse pasar a la siguiente hoja hasta que esté cargada». Al lector no se le deja pasar a la hoja contigua
// mientras esa hoja se está cargando (se le enseña la barra de carga superpuesta, ver _plBar*); nunca llega a una hoja a medias.
// Si la hoja ha FALLADO (reintentando) o lleva demasiado, se deja pasar —se verá su aviso de error— para que una hoja rota o un
// servidor que no contesta no dejen al lector atrapado. Los SALTOS deliberados (barra de hojas, botones del autor, «Volver a
// leer») no pasan por aquí: llegan a la hoja destino como siempre, con su marcador y la barra mientras carga.
// ?rdgate=0 desactiva el bloqueo y la barra (pruebas / diagnóstico).
const _PL_GATE_MAX_MS = 60000;
function _plGateOn() { return _PL_QS.get('rdgate') !== '0'; }
function _plGateClosed(i) {
  if (!_plGateOn()) return false;
  const p = RS.panels[i];
  if (!p || p.isCredits || p._st === 'ready' || p._st === 'error' || p._tries > 0) return false;
  // Sin ventana fija en ese lado (?rdahead=0 / ?rdbehind=0, solo diagnóstico) nadie carga esa hoja por adelantado: no se espera a que llegue.
  const L = _plLimits();
  if (i > RS.idx ? L.ahead < 1 : L.behind < 1) return false;
  if (p._ltAt && performance.now() - p._ltAt > _PL_GATE_MAX_MS) return false;   // seguro: no atrapar al lector
  return true;
}
// El lector ha intentado pasar y no se le deja: la barra se enseña ya (y «late» un momento para que se vea por qué).
function _plGateNotify() {
  _PL.stats.gated++;
  _LB.force = true;
  _plBarUpdate();
  const el = _plBarEl();
  if (el) { el.classList.remove('rd-lb-pulse'); void el.offsetWidth; el.classList.add('rd-lb-pulse'); }
}

// ── Barra de carga superpuesta (v41.78) ───────────────────────────────────────
// Alberto: «Cuando se acceda a la primera, debe aparecer superpuesta una barra de carga y no permitirse pasar a la siguiente hoja
// hasta que esté cargada». Es una píldora inferior (pointer-events:none: nunca estorba a un gesto) con el progreso REAL de las hojas
// de la ventana fija que aún se están cargando (bytes de las animaciones, capas, imágenes…; ver _plProg). Aparece al abrir la obra y
// en cuanto una contigua de la hoja actual no está lista (con una espera corta para no parpadear en cargas casi instantáneas,
// salvo que el lector intente pasar o que sea la propia hoja actual la que falta), y se va cuando todas están listas. El texto
// reutiliza «Cargando hoja N…» / «No se pudo cargar la hoja N. Reintentando…» (los mismos del marcador de hoja).
const _LB = { el: null, fill: null, label: null, shown: false, since: 0, force: false, raf: 0, sess: null, sig: '', pct: 0, lastTxt: null, lastPct: -1, timer: 0 };
const _LB_GRACE_MS = 350;
function _plBarEl() {
  if (_LB.el && _LB.el.isConnected) return _LB.el;
  const el = document.getElementById('readerLoadBar');
  if (!el) return null;
  _LB.el = el; _LB.fill = document.getElementById('readerLoadFill'); _LB.label = document.getElementById('readerLoadLabel');
  return el;
}
// Hojas que el lector está esperando ahora: la actual y sus contiguas que aún no están listas.
function _plBarTargets() {
  const out = [], c = RS.idx || 0, L = _plLimits();
  for (const d of [0, 1, -1]) {
    if (d > 0 && L.ahead < 1) continue;    // sin ventana fija en ese lado (diagnóstico: ?rdahead=0 / ?rdbehind=0) no se espera esa hoja
    if (d < 0 && L.behind < 1) continue;
    const p = RS.panels[c + d];
    if (p && !p.isCredits && p._st !== 'ready') out.push(p);
  }
  return out;
}
function _plProg(panel, v) { // progreso (0..1) de la hoja mientras se carga; solo sube
  if (!(v > (panel._pg || 0))) return;
  panel._pg = v > 1 ? 1 : v;
  _plBarUpdate();
}
function _plBarUpdate() { // idempotente y barato: el DOM se toca como mucho una vez por fotograma
  if (_LB.raf || !_plGateOn()) return;
  _LB.raf = requestAnimationFrame(_plBarPaint);
}
function _plBarPaint() {
  _LB.raf = 0;
  const el = _plBarEl(); if (!el) return;
  const tg = _plGateOn() ? _plBarTargets() : [];
  if (!tg.length) {
    if (_LB.shown) { el.classList.remove('rd-lb-on'); el.setAttribute('aria-hidden', 'true'); _LB.shown = false; }
    _LB.sess = null; _LB.since = 0; _LB.force = false; _LB.sig = ''; _LB.pct = 0; _LB.lastTxt = null; _LB.lastPct = -1;
    clearTimeout(_LB.timer); _LB.timer = 0;
    return;
  }
  const now = performance.now(), cur = RS.idx || 0;
  if (!_LB.sess) { _LB.sess = new Set(); _LB.since = now; }
  _LB.sess.forEach(p => { if (Math.abs(RS.panels.indexOf(p) - cur) > 1) _LB.sess.delete(p); }); // ya no es una de las que se esperan
  tg.forEach(p => _LB.sess.add(p));
  const failed = tg.find(p => p._tries > 0 || p._st === 'error');
  const waited = now - _LB.since;
  if (!(_LB.force || failed || tg.indexOf(RS.panels[cur]) >= 0 || waited >= _LB_GRACE_MS)) {
    if (!_LB.timer) _LB.timer = setTimeout(() => { _LB.timer = 0; _plBarUpdate(); }, Math.max(20, _LB_GRACE_MS - waited + 20));
    return;
  }
  // progreso del conjunto: las ya listas cuentan 1; solo sube mientras el conjunto de hojas esperadas no cambie
  let sum = 0, ids = [];
  _LB.sess.forEach(p => { sum += (p._st === 'ready') ? 1 : Math.min(0.99, p._pg || 0); ids.push(p.id); });
  let pct = Math.round(100 * sum / Math.max(1, _LB.sess.size));
  const sig = ids.join(',');
  if (sig === _LB.sig) pct = Math.max(pct, _LB.pct); else _LB.sig = sig;
  _LB.pct = pct;
  const sh = failed || tg[0];
  const txt = I18n.t(failed ? 'reader_sheetLoadError' : 'reader_sheetLoading', { n: RS.panels.indexOf(sh) + 1 });
  if (!_LB.shown) { el.classList.add('rd-lb-on'); el.removeAttribute('aria-hidden'); _LB.shown = true; }
  el.classList.toggle('rd-lb-fail', !!failed);
  if (_LB.lastTxt !== txt && _LB.label) { _LB.label.textContent = txt; _LB.lastTxt = txt; }
  if (_LB.lastPct !== pct && _LB.fill) { _LB.fill.style.width = pct + '%'; el.setAttribute('aria-valuenow', String(pct)); _LB.lastPct = pct; }
}

// Fija la ventana vigente (_PL.keep) y suelta las hojas que han quedado fuera de ella. Barato: se llama desde el
// planificador (tras cada llegada y cada hoja lista). Nunca suelta la hoja que se está viendo ni una que se está
// descargando/preparando (esas se sueltan al terminar, cuando el planificador vuelve a pasar).
function _plEnforce() {
  if (!_PL.on) return;
  if (!_plWinActive()) { _PL.keep = null; return; }
  const keep = _PL.keep = _plKeepSet();
  for (let i = 0; i < RS.panels.length; i++) {
    const p = RS.panels[i];
    if (p.isCredits || keep.has(i) || i === RS.idx) continue;
    if (p._st === 'ready' || (p._st === 'fetched' && !RS._srcResident)) _plEvict(p, i);
  }
  if (RS._scroll) _plSlides(keep);
}

// Modo scroll: cada hoja tiene su lienzo (pw×ph) dentro de su slide, y antes se quedaban todos reservados para siempre
// (1,1 MB cada uno con el tamaño de hoja actual, más su capa de composición): con obras largas, cientos de MB sin que
// nadie los viera. Los de las hojas que quedan fuera de la ventana (y no son contiguas a la actual) se encogen a 1×1 en
// blanco —el slide conserva su tamaño en pantalla por CSS, así que al pasar rápido por él se ve una hoja en blanco, igual que
// el marcador sin su texto— y recuperan su tamaño antes de que nada pinte en ellos (ver _render / _plSlideFitCtx).
function _plSlideShrink(pi) {
  const x = RS.panels[pi] && RS.panels[pi]._scrollCtx;
  if (!x || (x.canvas.width === 1 && x.canvas.height === 1)) return;
  x.canvas.width = 1; x.canvas.height = 1;
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 1, 1);
}
function _plSlideFit(pi) { // → true si estaba encogido y se le ha devuelto su tamaño
  const x = RS.panels[pi] && RS.panels[pi]._scrollCtx;
  if (!x) return false;
  const c = x.canvas, b = _rBacking(pi, parseFloat(c.style.width) || 0); // v42.43: el tamaño que toca es el de _rBacking (hoja con tinta HD: a resolución de pantalla)
  if (c.width === b.w && c.height === b.h) return false;
  _rSizeCanvas(c, pi);
  return true;
}
function _plSlides(keep) {
  for (let i = 0; i < RS.panels.length; i++) {
    if (keep.has(i) || Math.abs(i - RS.idx) <= 1) {
      if (!_plSlideFit(i)) continue;
      // recién devuelto: se rellena con el marcador (o con la hoja, si ya está lista; esa espera un hueco sin interacción)
      if (RS.panels[i]._st === 'ready') _plPreRender(i); else _plRenderSlide(i, 0);
    } else _plSlideShrink(i);
  }
}
// Un lienzo de slide encogido recupera su tamaño antes de pintar en él (cualquier camino que llegue a _render).
function _plSlideFitCtx(ctx, pi) {
  if (!RS._scroll || !ctx || !ctx.canvas) return;
  const c = ctx.canvas, b = _rBacking(pi, parseFloat(c.style.width) || 0); // v42.43: ver _plSlideFit
  if (c.width !== b.w || c.height !== b.h) _rSizeCanvas(c, pi);
}

// Imágenes de flujo de texto que usan las capas de esta hoja (clave de _tdImgCache).
function _plRichSrcs(panel) {
  const out = [];
  for (const layer of (panel.layers || [])) {
    if (!layer || !Array.isArray(layer.richLines)) continue;
    for (const line of layer.richLines) if (line && line.kind === 'image' && line.src) out.push(line.src);
  }
  return out;
}

// Suelta todo lo pesado de una hoja (imágenes decodificadas, fotogramas, datos de las capas, copia limpia) y la deja
// como si no se hubiera cargado nunca; se conserva solo su resumen de navegación (_nav). Si el lector vuelve a ella,
// el planificador la trae otra vez.
function _plEvict(panel, pi) {
  const mine = _plRichSrcs(panel);
  _plDisposeSeqs(panel); // v41.78: decodificadores y fotogramas nativos de sus animaciones
  try { if (panel._dfGrp && window.CxDefocus && CxDefocus.release) CxDefocus.release(panel._dfGrp); } catch (_) {} // v42.56: sus desenfoques precalculados
  for (const im of (panel.layerImgs || [])) {
    if (!im) continue;
    _rMipFree(im); // v42.43: mipmaps de la tinta HD (ver «TINTA HD CON DEFINICIÓN»)
    if (im.tagName === 'IMG') { im.onload = im.onerror = null; try { im.removeAttribute('src'); } catch (_) {} }
    else if (im.getContext) { try { im.width = 0; im.height = 0; } catch (_) {} } // lienzo de un GIF/APNG: libera ya su memoria
  }
  for (const l of (panel.layers || [])) {
    if (!l) continue;
    if (l._btnAlphaOc) { try { l._btnAlphaOc.width = 0; l._btnAlphaOc.height = 0; } catch (_) {} }
  }
  panel.layerImgs = [];
  if (RS._srcResident) {
    // Sesión con copia offline: los datos viven en RS._sourcePanels (no hay de dónde volver a pedirlos); la hoja
    // vuelve a 'fetched' con capas limpias, listas para decodificarse de nuevo.
    const src = RS._sourcePanels && RS._sourcePanels[pi];
    panel.layers = _cloneJson((src && src.layers) || []);
    panel.texts  = _cloneJson((src && src.texts)  || []);
    panel._st = 'fetched';
  } else {
    panel.layers = []; panel.texts = []; panel._raw = null;
    if (RS._sourcePanels) RS._sourcePanels[pi] = null;
    // Miniatura de una hoja sin capas: se vuelve a pedir si hace falta (ver _plFetchRaw).
    if (panel._row) delete panel._row.data_url;
    delete panel.data_url;
    panel._st = 'idle';
  }
  panel._tries = 0; panel._retryAt = 0; panel._w = 0; panel._pg = 0; panel._ltAt = 0;
  RS._allLoadedAt = 0;
  _PL.stats.evicted++;
  if (mine.length) {
    const still = new Set();
    for (const q of RS.panels) for (const s of _plRichSrcs(q)) still.add(s);
    for (const s of mine) if (!still.has(s)) delete _tdImgCache[s];
  }
}

function _plSchedule() {
  if (_PL.scheduled || !_PL.on) return;
  _PL.scheduled = true;
  Promise.resolve().then(() => { _PL.scheduled = false; _plPump(); });
}

function _plPump() {
  if (!_PL.on) return;
  _plEnforce(); // v41.68: ventana de memoria — fija _PL.keep y suelta las hojas que han quedado fuera
  const now = Date.now();
  // 1) La hoja que se está viendo: prioridad absoluta, sin límites de carril.
  const cur = RS.panels[RS.idx];
  const curPending = !!cur && !cur.isCredits && cur._st !== 'ready';
  if (curPending && !(cur._retryAt > now)) {
    const wait = _plSettleWait();
    if (wait > 0) _plArmSettle(wait);
    else if (cur._st === 'idle') _plStartFetch(cur);
    else if (cur._st === 'fetched') _plStartPrepare(cur);
  }
  // 1b) v41.78 — VENTANA FIJA: con la hoja actual lista, la siguiente y la anterior se piden y se preparan YA, sin esperar al
  // segundo plano ni a que el usuario esté quieto (ver _plStep): hasta que estén listas no se puede pasar a ellas (_plGateClosed).
  if (!curPending && _PL.on) {
    const pin = _plPinned();
    for (const i of [RS.idx + 1, RS.idx - 1]) {
      if (!pin.has(i)) continue;
      const p = RS.panels[i];
      if (!p || p.isCredits || p._retryAt > now) continue;
      if (p._st === 'idle') _plStartFetch(p);
      else if (p._st === 'fetched') _plStartPrepare(p);
    }
  }
  // 2) Segundo plano — solo cuando la hoja actual ya está lista (o en la descarga offline, que lo pide todo)
  if (_PL.bg && (!curPending || _PL.forceAll)) {
    // Carril de red
    while (_PL.netActive < _PL.netMax && _plCount('fetched') < _PL.bufMax) {
      const p = _plBest('idle'); if (!p) break;
      _plStartFetch(p);
    }
    // Carril de CPU. Una hoja de fondo no arranca con el usuario interactuando (ni su primera capa compite
    // con el gesto): se reintenta en cuanto acabe — ver _plArmBusyRetry.
    if (_PL.cpuActive < _PL.cpuMax) {
      const p = _plBest('fetched');
      if (p) {
        const why = _plBusy();
        if (why) { _plNotePause(why); _plArmBusyRetry(why); }
        else _plStartPrepare(p);
      }
    }
    // Escaneo de botones «ir a hoja» de las hojas que quedan fuera de la ventana — solo con la ventana ya servida
    // (nada descargándose ni esperando), el usuario quieto y el navegador libre; de una en una.
    if (_PL.keep && !_PL.scanBusy && _PL.netActive === 0 && _PL.cpuActive === 0 && !_plBest('idle') && !_plBest('fetched')) {
      const p = _plScanNext();
      if (p) {
        const why = _plBusy();
        if (why) { _plNotePause(why); _plArmBusyRetry(why); }
        else _plStartScan(p);
      }
    }
  }
  _plArmRetry();
}

// Vuelve a mirar al planificador cuando el motivo de la pausa (gesto, scroll, pestaña oculta…) haya pasado.
function _plArmBusyRetry(why) {
  if (_PL.busyTimer) return;
  _PL.busyTimer = setTimeout(() => { _PL.busyTimer = null; _plSchedule(); }, why === 'hidden' ? 400 : 90);
}

// Modo scroll: mientras el scroll nativo sigue en marcha (un «fling» por varias hojas aún sin cargar) no se pide cada
// hoja por la que se pasa —cada una competiría por la red con la hoja donde acaba parándose el usuario (medido: 7,8 s
// frente a 1,2 s con red lenta)— sino solo la que queda donde se para (≈90 ms sin eventos de scroll). Tope de 400 ms
// desde la llegada a la hoja, para que un arrastre lento y continuo sobre una hoja sin cargar no la deje esperando.
// Devuelve los ms que aún hay que esperar (≤ 0: pedirla ya). En modo fixed no hay scroll: sin espera.
function _plSettleWait() {
  if (!RS._scroll || _PL.forceAll) return 0;
  const t = performance.now();
  const quiet = 90 - (t - _PL.lastScroll);
  const cap   = 400 - (t - (_PL.arrIdx === RS.idx ? _PL.arrivedAt : 0));
  return Math.min(quiet, cap);
}
function _plArmSettle(ms) {
  if (_PL.settleTimer) return;
  _PL.settleTimer = setTimeout(() => { _PL.settleTimer = null; _plSchedule(); }, Math.max(20, ms + 3));
}

// Despierta al planificador cuando venza la espera de la hoja que antes falló.
function _plArmRetry() {
  clearTimeout(_PL.retryTimer); _PL.retryTimer = null;
  let next = Infinity; const now = Date.now();
  for (const p of RS.panels) { if (!p.isCredits && p._retryAt > now && (p._st === 'idle' || p._st === 'fetched') && p._retryAt < next) next = p._retryAt; }
  if (next < Infinity) _PL.retryTimer = setTimeout(_plSchedule, Math.max(50, next - now));
}

async function _plStartFetch(panel) {
  panel._st = 'fetching'; _PL.netActive++;
  if (!panel._ltAt) panel._ltAt = performance.now();
  _plBarUpdate();
  try {
    await _plFetchRaw(panel);
    panel._st = 'fetched'; panel._tries = 0; _PL.stats.fetched++;
  } catch (e) { _plFail(panel, 'idle', e); }
  finally { _PL.netActive--; _plSchedule(); }
}

async function _plStartPrepare(panel) {
  panel._st = 'preparing'; _PL.cpuActive++;
  if (!panel._ltAt) panel._ltAt = performance.now();
  let ok = false;
  try { await _plPrepareData(panel); ok = true; }
  catch (e) { _plFail(panel, panel._raw ? 'fetched' : 'idle', e); }
  finally { _PL.cpuActive--; _plSchedule(); }
  if (!ok) return;
  await _plFonts(panel);
  await _plWarmBlur(panel);   // v42.56: el desenfoque, listo antes de que la hoja se vea (la actual y sus contiguas no se abren hasta entonces)
  panel._st = 'ready'; panel._tries = 0; _PL.stats.prepared++;
  panel._pg = 1; panel._ltAt = 0;
  try { _plOnReady(panel); } catch (e) { console.error('[reader] hoja lista:', e); }
  _plSchedule(); // si era la hoja actual, el segundo plano estaba en pausa mientras se cargaba: que siga
}

function _plFail(panel, backTo, e) {
  panel._tries = (panel._tries || 0) + 1;
  _PL.stats.errors++;
  panel._err = String((e && e.message) || e).slice(0, 160);
  if (panel._tries >= _PL.maxTries && !_plIsCurrent(panel)) { panel._st = 'error'; _plGateChanged(); return; }
  _PL.stats.retries++;
  panel._st = backTo;
  panel._retryAt = Date.now() + Math.min(15000, 800 * Math.pow(2, panel._tries - 1)); // 0,8 · 1,6 · 3,2 · 6,4 · 12,8 · 15 s
  // La hoja que se está viendo cambia su aviso a «No se pudo cargar…» mientras reintenta.
  if (_plIsCurrent(panel) && RS.ctx) _render();
  _plGateChanged(); // v41.78: una hoja contigua que falla deja de bloquear el paso (se verá su aviso) y la barra cambia a «No se pudo cargar…»
}

// ── Escaneo de navegación (v41.68) ────────────────────────────────────────────
// Las reglas de navegación dirigida miran los botones «ir a hoja» de TODA la obra (una hoja es «destino de un salto»
// si un botón de cualquier otra apunta a ella — ver _panelIsJumpTarget). Con la ventana de memoria las hojas lejanas no
// se cargan, así que su resumen (_nav) se obtiene aparte: se bajan las filas de la hoja (v42.27: por la caché de sesión, así
// que no se repite al llegar a ella), se descomprime cada capa y solo si su JSON menciona un botón se parsea; nada se
// decodifica ni se guarda en memoria salvo el resumen. Una hoja cada vez, con la red y el navegador libres; no en
// dispositivos de ≤1 GB ni con el ahorro de datos activado. (Hasta v41.67 esa misma información llegaba porque el segundo
// plano cargaba todas las hojas.) v42.27: si la obra trae el resumen precalculado (panels.nav, ver _plNavFromRow) las hojas
// que lo tienen no se escanean —ni se baja nada—, y eso vale también en los dispositivos de ≤1 GB y con ahorro de datos.
function _plScanNext() {
  if (_PL_QS.get('rdscan') === '0') return null;
  const dm = Number(navigator.deviceMemory) || 0;
  if (dm && dm <= 1) return null;
  try { if (navigator.connection && navigator.connection.saveData) return null; } catch (_) {}
  let best = null, bk = Infinity; const now = Date.now();
  for (let i = 0; i < RS.panels.length; i++) {
    const p = RS.panels[i];
    if (p.isCredits || (p._nav && !p._nav.old) || p._st !== 'idle' || (p._scanTries || 0) >= 3 || (p._scanAt || 0) > now) continue;
    const k = _plKey(i);
    if (k < bk) { bk = k; best = p; }
  }
  return best;
}
async function _plScanNav(panel) {
  // v42.27: las filas pasan por la caché de sesión (_plFetchRows): lo que baja el escaneo no se tira, se guarda en el dispositivo
  // y, si el lector llega a esa hoja, se lee de ahí en vez de volver a pedirlo a la nube (antes: layer_data dos veces por hoja).
  const rec = await _plFetchRows(panel);
  const layers = [];
  for (const r of rec.layerRows) {
    let s = null;
    try { s = await _czDecompress(r.layer_data); } catch (_) { s = null; }
    if (s && s.indexOf('"_buttonAction"') >= 0) {
      try {
        const l = JSON.parse(s);
        if (l) layers.push({ _buttonAction: l._buttonAction, hidden: l.hidden, _uid: l._uid, _drawLayerId: l._drawLayerId, _fillLayerId: l._fillLayerId });
      } catch (_) {}
    }
    s = null;
    await _plStep(panel);
  }
  // v42.81: un botón en una capa oculta de un dibujo a mano sigue vivo si se ve alguna otra capa del dibujo: se buscan.
  const gids = layers.filter(l => l.hidden).map(l => l._drawLayerId || l._uid || l._fillLayerId).filter(Boolean);
  if (gids.length) {
    for (const r of rec.layerRows) {
      let s = null;
      try { s = await _czDecompress(r.layer_data); } catch (_) { s = null; }
      if (s && gids.some(g => s.indexOf(g) >= 0)) {
        try { const l = JSON.parse(s); if (l) layers.push({ hidden: l.hidden, _uid: l._uid, _drawLayerId: l._drawLayerId }); } catch (_) {}
      }
      s = null;
      await _plStep(panel);
    }
  }
  return _plNavOf(layers);
}
async function _plStartScan(panel) {
  _PL.scanBusy = true;
  try {
    const nav = await _plScanNav(panel);
    const prev = panel._nav;
    if (!prev || prev.old) { // si mientras tanto se cargó entera, ya tiene el resumen exacto
      panel._nav = nav;
      if (prev && RS._scroll) { _plRefreshSnapStops(); _updateContainerTouchAction(); } // v42.81: podía contar botones ocultos
      else _plNavLearned(panel);
    }
    _PL.stats.scanned++;
  } catch (e) {
    panel._scanTries = (panel._scanTries || 0) + 1;
    panel._scanAt = Date.now() + 4000 * panel._scanTries;
    setTimeout(_plSchedule, 4000 * panel._scanTries + 50);
  } finally { _PL.scanBusy = false; _plSchedule(); }
}
// Una hoja con botones «ir a hoja» acaba de conocerse (cargada o escaneada): en modo scroll, las hojas implicadas pasan
// a detenerse siempre al hacer scroll rápido y el contenedor recalcula sus gestos permitidos.
function _plNavLearned(panel) {
  if (RS._scroll && panel._nav && panel._nav.btn) { _plRefreshSnapStops(); _updateContainerTouchAction(); }
}

// El lector ha llegado a una hoja (cualquier vía: avanzar, retroceder, saltar, scroll): si no está lista,
// que se cargue ya — sin esperar a la cola ni a los reintentos pendientes. dir = sentido de llegada
// ('fwd' | 'back'), que decide qué textos secuenciales quedan revelados cuando la hoja termine de cargar.
function _plOnArrive(idx, dir) {
  RS._arrDir = dir || 'fwd';
  _rdPosArrive(idx); // v42.17: apunta la hoja para retomar la lectura (ver «RETOMAR LA LECTURA»)
  if (_PL.arrIdx !== idx) { _PL.arrIdx = idx; _PL.arrivedAt = performance.now(); }
  const p = RS.panels[idx];
  _plGateChanged(); // v41.78: las contiguas de la nueva hoja actual pueden no estar listas (gestos y barra de carga)
  if (!p || p.isCredits || p._st === 'ready') { _plSchedule(); return; } // la ventana de memoria se desplaza con la hoja actual
  if (p._st === 'error') { p._st = (p._raw ? 'fetched' : 'idle'); p._tries = 0; }
  p._retryAt = 0;
  _plSchedule();
}

// El estado de «puedo pasar a la contigua» ha podido cambiar (llegada, hoja lista, hoja que falla): gestos del contenedor de scroll
// (touch-action) y barra de carga.
function _plGateChanged() {
  try { if (RS._scroll) _updateContainerTouchAction(); } catch (_) {}
  _plBarUpdate();
}

// ¿Está la hoja ACTUAL aún cargándose sin haber fallado? (avanzar queda en espera; si ya ha fallado, se deja pasar)
function _plCurrentLoading() {
  const p = RS.panels[RS.idx];
  return !!p && !p.isCredits && p._st !== 'ready' && !(p._tries > 0) && p._st !== 'error';
}

// Textos revelados al llegar a una hoja según el sentido de llegada — misma lógica que advance()/goBack()
// y que el detector de scroll (modo scroll): hacia delante, el primero; hacia atrás, todos.
function _plArrivalTextStep(panel, dir) {
  const seq = (panel.text_mode || 'sequential') === 'sequential';
  const n = (panel.texts || []).length;
  if (!seq || !n) return 0;
  return dir === 'back' ? n : 1;
}

// Marcador de una hoja que aún no está lista: página en blanco con el aviso centrado. Se redibuja solo
// cuando cambia su estado (carga/error) y desaparece al quedar lista la hoja (ver _plOnReady).
function _plDrawPlaceholder(ctx, pw, ph, panel) {
  const failed = (panel._tries > 0) || panel._st === 'error';
  const n = RS.panels.indexOf(panel) + 1;
  const msg = I18n.t(failed ? 'reader_sheetLoadError' : 'reader_sheetLoading', { n });
  ctx.save();
  ctx.clearRect(0, 0, pw, ph);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, pw, ph);
  const fs = Math.round(pw * 0.052); // proporcional al ancho: en pantalla se ve igual de grande en hojas verticales y horizontales
  ctx.font = '500 ' + fs + 'px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = failed ? '#b3261e' : '#8a8a8a';
  const maxW = pw * 0.8, lines = []; let cur = '';
  msg.split(' ').forEach(w => {
    const t = cur ? cur + ' ' + w : w;
    if (cur && ctx.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t;
  });
  if (cur) lines.push(cur);
  const lh = fs * 1.4, y0 = ph / 2 - (lines.length - 1) * lh / 2;
  lines.forEach((l, i) => ctx.fillText(l, pw / 2, y0 + i * lh));
  ctx.restore();
}

// Pinta el canvas de la hoja i en modo scroll SIN moverse a ella (mismo cambio temporal de RS.idx/RS.ctx que
// usa _readerGifTick para redibujar en segundo plano). RS.isCredits se aparta mientras: _render() lo
// interpretaría como «se sale de los créditos» y quitaría sus botones aunque sigan en pantalla.
function _plRenderSlide(pi, textStep) {
  const panel = RS.panels[pi];
  if (!panel || !panel._scrollCtx) return;
  const sIdx = RS.idx, sCtx = RS.ctx, sStep = RS.textStep, sCred = RS.isCredits;
  RS.idx = pi; RS.ctx = panel._scrollCtx; RS.textStep = textStep || 0;
  if (!panel.isCredits) RS.isCredits = false;
  _pageNavSuppressUpdate = true;
  try { _render(); }
  finally { _pageNavSuppressUpdate = false; RS.idx = sIdx; RS.ctx = sCtx; RS.textStep = sStep; RS.isCredits = sCred; }
}
// Igual, pero esperando un hueco sin interacción (una hoja de segundo plano recién lista, que no es la que se
// está viendo): su primer dibujado decodifica imágenes grandes y no debe caer en medio de un gesto.
async function _plPreRender(pi) {
  const panel = RS.panels[pi];
  if (!panel) return;
  const wanted = () => RS.panels[pi] === panel && pi !== RS.idx && !!RS._scroll; // si el usuario ya está en ella, se pintó al llegar
  if (!(await _plWaitQuiet(wanted))) return;
  _plRenderSlide(pi, 0);
}

// Reloj de animaciones: se arranca una sola vez, cuando la obra tiene (o recibe, al cargar una hoja de
// segundo plano) alguna animación o trayectoria.
function _ensureGifLoop() {
  if (RS._gifLoopOn) return;
  RS._gifLoopOn = true;
  requestAnimationFrame(_readerGifTick);
}
// ¿Tiene la hoja algo que el reloj de animaciones deba mover? (GIF/APNG/animación por instrucciones, trayectoria o
// animaciones dentro de un flujo de texto — las mismas cosas que _readerGifTick avanza).
function _plHasAnimated(panel) {
  return !!panel && (panel.layers || []).some(l => l && (l._gifReady || l._animReady || (l._motionPath && l._motionPath.length >= 2) ||
    (Array.isArray(l.richLines) && l.richLines.some(rl => rl && rl._animReady))));
}

// Hojas cuyas animaciones hay que mover estando en la hoja idx: solo la actual — en modo scroll, además sus contiguas
// MIENTRAS se desliza (con un gesto en curso o el scroll con inercia aún moviéndose: es cuando asoman). En reposo una hoja
// contigua no se ve, y mantener su animación en marcha costaba un reloj a 60 fps, ~10 repintados y ~230 drawImage por
// segundo en un lienzo fuera de pantalla, sin que nadie lo viera.
function _plTickRange(idx) {
  const peek = !!RS._scroll && (_PL.ptrDown > 0 || performance.now() < _PL.scrollUntil + 300);
  return [Math.max(0, peek ? idx - 1 : idx), Math.min(RS.panels.length - 1, peek ? idx + 1 : idx)];
}
// ¿Hay algo que animar entre lo que se puede ver estando en la hoja idx?
function _plVisibleAnimated(idx) {
  const r = _plTickRange(idx);
  for (let k = r[0]; k <= r[1]; k++) if (_plHasAnimated(RS.panels[k])) return true;
  return false;
}

// Una hoja de segundo plano (o la que se esperaba) acaba de quedar lista.
function _plOnReady(panel) {
  const pi = RS.panels.indexOf(panel);
  if (_plHasAnimated(panel) && _plVisibleAnimated(RS.idx)) _ensureGifLoop(); // v41.68: una hoja animada lejana no pone en marcha el reloj
  const scroll = RS._scroll;
  // Botones «ir a hoja» de la hoja recién cargada: si hay alguno, el destino de ese salto (y esta misma
  // hoja) quedan con scroll-snap-stop forzoso y la hoja actual puede pasar a ser destino de salto.
  _plNavLearned(panel);
  if (pi === RS.idx) {
    // Es la hoja que se está viendo (el usuario esperaba): se completa la llegada que no pudo hacerse sin
    // sus datos — textos revelados según el sentido, animaciones desde el principio y primer dibujado.
    RS.textStep = _plArrivalTextStep(panel, RS._arrDir);
    RS.fadeAlpha = 0;
    _rArmPanel(pi);   // v43.27: en modo desplazamiento, cuando además esté quieta; en modo fijo, ya (como siempre)
    if (scroll) { scroll.activate(pi); _updateContainerTouchAction(); }
    else _resizeCanvas();
    _render();
    if (scroll) scroll.updateOverlay();
  } else if (scroll) {
    _plPreRender(pi).catch(() => {}); // su canvas ya queda pintado cuando se llegue a ella
  }
  _plGateChanged(); // v41.78: una contigua que acaba de quedar lista deja de bloquear el paso; la barra de carga se actualiza
  _pageNavUpdate();
  _plCheckAllLoaded();
}

function _plRefreshSnapStops() {
  const container = document.getElementById('scrollReader');
  if (!container) return;
  Array.from(container.children).forEach((slide, pi) => {
    const p = RS.panels[pi]; if (!p) return;
    slide.style.scrollSnapStop = (_plGateOn() || _panelHasNavButton(p) || _panelIsJumpTarget(pi)) ? 'always' : '';
  });
}

function _plAllReady() {
  for (const p of RS.panels) { if (!p.isCredits && p._st !== 'ready') return false; }
  return true;
}
// RS._allLoadedAt = instante en que estuvieron listas todas a la vez (con la ventana de memoria de v41.68 solo ocurre
// en obras que caben en ella, o con ?rdwin=all; al soltar una hoja vuelve a 0).
function _plCheckAllLoaded() {
  if (!_plAllReady()) return;
  if (!RS._allLoadedAt) RS._allLoadedAt = Math.round(performance.now());
  const w = _PL.allWaiters.splice(0);
  w.forEach(fn => fn(true));
}


// Copias limpias de TODAS las hojas para la descarga offline (v41.68). Las hojas que están en memoria ya tienen la suya
// (RS._sourcePanels[i]); las que se soltaron o nunca se cargaron se bajan y se parsean aquí, SIN decodificar ninguna
// imagen y sin dejarlas en memoria al terminar — antes (v41.52) la descarga lo traía todo a «lista» a la
// vez, que es justo lo que agota la memoria de un móvil. Devuelve el array de copias (índice = hoja) o null si alguna
// no se pudo traer en el plazo.
async function _plCollectOne(i) {
  const real = RS.panels[i];
  for (let k = 0; ; k++) {
    // Hoja «de usar y tirar»: comparte la fila (_row) con la real pero no entra en RS.panels.
    const tmp = { id: real.id, orientation: real.orientation, text_mode: real.text_mode, _row: real._row, layers: [], texts: [], layerImgs: [], _raw: null, _turbo: true };
    try {
      await _plFetchRaw(tmp);
      await _plParse(tmp, i); // deja la copia limpia en RS._sourcePanels[i]
      const src = RS._sourcePanels[i];
      if (real._st !== 'ready' && real._st !== 'preparing') {
        // La hoja real no está en memoria: no se deja nada colgando (ni la copia ni la miniatura de una hoja sin capas).
        if (RS._sourcePanels[i] === src) RS._sourcePanels[i] = null;
        if (real._row) delete real._row.data_url;
      }
      return src;
    } catch (e) {
      if (k >= 2) return null;
      await _plSleep(600 * (k + 1));
    }
  }
}
async function _plCollectSources() {
  const n = RS._sourcePanels ? RS._sourcePanels.length : 0;
  const out = new Array(n).fill(null), need = [];
  for (let i = 0; i < n; i++) { if (RS._sourcePanels[i]) out[i] = RS._sourcePanels[i]; else need.push(i); }
  let next = 0, failed = false;
  const deadline = Date.now() + 180000;
  const worker = async () => {
    while (!failed) {
      const j = next++;
      if (j >= need.length) return;
      if (Date.now() > deadline) { failed = true; return; }
      const src = await _plCollectOne(need[j]);
      if (!src) { failed = true; return; }
      out[need[j]] = src;
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  if (failed || out.some(p => !p)) return null;
  return out;
}

// Detecta interacción del usuario para no competir con ella (ver _plBusy).
function _plWatchInput() {
  if (_PL.watching) return;
  _PL.watching = true;
  const mark = () => { _PL.lastInput = performance.now(); };
  const o = { capture: true, passive: true };
  window.addEventListener('pointerdown',   () => { _PL.ptrDown++; mark(); if (RS._scroll) _ensureGifLoop(); }, o);
  const up = () => { _PL.ptrDown = Math.max(0, _PL.ptrDown - 1); mark(); };
  window.addEventListener('pointerup', up, o);
  window.addEventListener('pointercancel', up, o);
  window.addEventListener('touchstart', mark, o);
  window.addEventListener('touchmove',  mark, o);
  window.addEventListener('wheel',      mark, o);
  window.addEventListener('keydown',    mark, o);
  // Un scroll (nativo, con inercia y scroll-snap) mantiene a raya el trabajo de fondo mientras dura.
  window.addEventListener('scroll', () => { const t = performance.now(); _PL.scrollUntil = t + 250; _PL.lastScroll = t; if (RS._scroll) _ensureGifLoop(); }, o);
  // Al volver a la pestaña, el segundo plano sigue sin esperar al temporizador; al ocultarla, la ventana de memoria
  // se encoge (ver _plLimits) para que Android tenga menos motivos para matar el proceso en segundo plano.
  document.addEventListener('visibilitychange', () => { _plSchedule(); if (!document.hidden) _plWarmWindow(); }); // v42.56: y rehace los desenfoques precalculados (la caché se vacía al ocultarse)
  // Al volver la red, las hojas rendidas se reintentan.
  window.addEventListener('online', () => {
    for (const p of RS.panels) { if (!p.isCredits && p._st === 'error') { p._st = (p._raw ? 'fetched' : 'idle'); p._tries = 0; p._retryAt = 0; } }
    _plSchedule();
  });
}

// Arranca el trabajo en segundo plano (el lector ya está abierto con la hoja 1).
function _plStartBackground() {
  _PL.on = true;
  _plWatchInput();
  _plCheckAllLoaded(); // obra de una sola hoja
  _plSchedule();       // v41.78: la hoja contigua a la 1 (ventana fija) se pide YA, no tras el calentamiento
  _plBarUpdate();
  // Breve calentamiento: que el primer dibujado y los gestos iniciales no compitan con las primeras respuestas.
  setTimeout(() => { _PL.bg = true; _plSchedule(); }, 250);
  try { _frStart(); } catch (e) { console.warn('[reader] registro de vuelo:', e); }
}

// ══════════════════════════════════════════════════════════════════════════
// REGISTRO DE VUELO (v41.68)
//
// Un cierre de la página por falta de memoria (el «se ha producido un error al mostrar esta web» de Chrome) no deja
// ninguna huella: no hay excepción, ni evento, ni consola. Para poder ver qué pasaba justo antes si volviera a ocurrir,
// el lector apunta cada pocos segundos —en el propio dispositivo (localStorage), sin enviar nada a ningún sitio— cuántas
// hojas tiene en memoria y cuáles, su peso estimado, la memoria de JavaScript (donde el navegador la da), la hoja que se
// ve y si la pestaña estaba visible. Al cerrar con normalidad (pagehide) se marca la sesión como terminada; si al abrir
// de nuevo la anterior NO está marcada, terminó de forma inesperada y sus últimas muestras dicen cómo estaba.
// Se ve añadiendo ?diag=1 al enlace del lector (queda activado en ese dispositivo; ?diag=0 lo quita).
// v42.54: todo esto (la grabadora y el informe) SOLO existe en los dispositivos con el diagnóstico activado desde Administración → Diagnóstico de la
// app (js/diag.js); en los demás el lector no graba nada ni guarda cx_rd_flight. ?diag=1 solo abre el informe si ese interruptor está activado.
// ══════════════════════════════════════════════════════════════════════════
const _FR_KEY = 'cx_rd_flight', _FR_MAX = 36, _FR_EVERY = 5000;
const _FR = { rec: null, prev: null, timer: null, on: false, box: null, boxTimer: null };

// v41.78: fotogramas nativos decodificados que retienen ahora las hojas en memoria (la actual suena y guarda varios; el resto, uno por animación).
function _frHeld() {
  let n = 0;
  try {
    for (const p of RS.panels) {
      if (p.isCredits || p._st !== 'ready') continue;
      for (const l of (p.layers || [])) {
        if (!l) continue;
        if (l._animSeq) n += l._animSeq.held();
        if (Array.isArray(l.richLines)) for (const r of l.richLines) if (r && r._animSeq) n += r._animSeq.held();
      }
    }
  } catch (_) {}
  return n;
}
function _frSample(tag) {
  const m = performance.memory; // solo Chrome/Android
  let w = 0; const res = [];
  RS.panels.forEach((p, i) => { if (!p.isCredits && p._st === 'ready') { res.push(i + 1); w += p._w || 0; } });
  return {
    t: Math.round(performance.now() / 1000), tag: tag || '',
    heap: m ? Math.round(m.usedJSHeapSize / 1048576) : null, tot: m ? Math.round(m.totalJSHeapSize / 1048576) : null,
    idx: (RS.idx || 0) + 1, n: RS.panels.filter(p => !p.isCredits).length,
    res: res.join(','), w: Math.round(w / 1048576), ev: _PL.stats.evicted, sc: _PL.stats.scanned, vis: document.hidden ? 'h' : 'v',
    nat: _PL.stats.native || 0, nf: _PL.stats.nativeFail || 0, gt: _PL.stats.gated || 0, hd: _frHeld(),
    nr: _PL.stats.netRows || 0, hr: _SS.st.hitR || 0, ha: _SS.st.hitA || 0, np: _PL.stats.navPre || 0, sm: _SS.mode || '-',
    xr: _PL.stats.xr || 0, xk: _PL.stats.xrKB || 0, // v42.45: capas pesadas bajadas de R2 (número y KB)
  };
}
function _frPush(tag) {
  const r = _FR.rec; if (!r || !_cxDiagOn()) return;   // v42.54: sin diagnóstico activado en este dispositivo no se guarda ninguna muestra
  r.samples.push(_frSample(tag)); if (r.samples.length > _FR_MAX) r.samples.shift();
  r.last = Date.now();
  try { localStorage.setItem(_FR_KEY, JSON.stringify(r)); } catch (_) {}
}
function _frStart() {
  // v42.54 (petición de Alberto): la grabadora SOLO funciona en los dispositivos con el diagnóstico activado (Administración → Diagnóstico de la
  // app; js/diag.js). Apagado de serie: ni muestras cada 5 s, ni escritura en localStorage, ni informe ?diag=1. Antes grababa en TODOS los dispositivos.
  if (_FR.on || !_cxDiagOn()) return; _FR.on = true;
  try { const s = localStorage.getItem(_FR_KEY); _FR.prev = s ? JSON.parse(s) : null; } catch (_) { _FR.prev = null; }
  _FR.rec = { v: 1, sid: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), start: Date.now(), work: RS._workId || '',
    mode: RS.navMode || 'fixed', dm: navigator.deviceMemory || null, dpr: window.devicePixelRatio || 1,
    scr: [window.innerWidth, window.innerHeight], lim: (() => { const l = _plLimits(); return [l.ahead, l.behind, Math.round(l.bytes / 1048576)]; })(),
    clean: false, last: Date.now(), samples: [] };
  _frPush('start');
  _FR.timer = setInterval(() => _frPush(''), _FR_EVERY);
  document.addEventListener('visibilitychange', () => _frPush(document.hidden ? 'hide' : 'show'));
  window.addEventListener('pagehide', () => { if (_FR.rec) { _FR.rec.clean = true; _frPush('end'); } });
  window.addEventListener('pageshow', e => { if (_FR.rec && e.persisted) { _FR.rec.clean = false; _frPush('restore'); } });
  if (_frDiagWanted()) _frDiagOpen();
}
function _frDiagWanted() {
  if (!_cxDiagOn()) return false;   // v42.54: el informe ?diag=1 también necesita el diagnóstico activado en este dispositivo
  const q = _PL_QS.get('diag');
  try {
    if (q === '1') { localStorage.setItem('cx_rd_diag', '1'); return true; }
    if (q === '0') { localStorage.removeItem('cx_rd_diag'); return false; }
    return localStorage.getItem('cx_rd_diag') === '1';
  } catch (_) { return q === '1'; }
}
function _frFmt(s) {
  return s.t + 's ' + s.vis + ' hoja ' + s.idx + '/' + s.n + ' en memoria [' + s.res + '] ≈' + s.w + 'MB · JS ' +
    (s.heap == null ? '-' : s.heap + '/' + s.tot + 'MB') + ' · soltadas ' + s.ev + ' · escaneadas ' + s.sc +
    ' · anim. nativas ' + (s.nat || 0) + '/' + (s.nf || 0) + 'fallos · pasos bloqueados ' + (s.gt || 0) + ' · fotogramas retenidos ' + (s.hd || 0) +
    ' · hojas pedidas a la nube ' + (s.nr || 0) + ' · servidas de la caché ' + (s.hr || 0) + '+' + (s.ha || 0) + 'anim (' + (s.sm || '-') + ') · navegación precalculada ' + (s.np || 0) +
    ' · capas pesadas de R2 ' + (s.xr || 0) + ' (' + (s.xk || 0) + ' kB)' + (s.tag ? ' (' + s.tag + ')' : '');
}
function _frReport() {
  const out = [];
  const head = r => 'obra ' + r.work + ' · modo ' + r.mode + ' · RAM ' + (r.dm || '?') + 'GB · DPR ' + r.dpr + ' · pantalla ' + r.scr.join('x') +
    ' · ventana (delante/detrás/MB) ' + (r.lim || []).join('/');
  out.push('— ' + I18n.t('reader_diagNow') + ' — ' + head(_FR.rec));
  _FR.rec.samples.slice(-8).forEach(s => out.push(_frFmt(s)));
  if (_PL.nativeErr) out.push('anim. nativas: último motivo de respaldo (UPNG) → ' + _PL.nativeErr);
  out.push(_roReport()); // v42.09: giro nativo de la pantalla (peticiones, respuestas, pantalla completa)
  out.push(_rgReport()); // v42.59: protección de los botones de esquina (giros detectados, toques ignorados, activaciones)
  const p = _FR.prev;
  if (p && p.samples) {
    const age = Math.round((_FR.rec.start - p.last) / 1000);
    out.push('— ' + I18n.t('reader_diagPrev') + ' (' + (p.clean ? I18n.t('reader_diagPrevClean') : I18n.t('reader_diagPrevAbnormal')) + ', hace ' + age + ' s del último dato) — ' + head(p));
    p.samples.slice(-10).forEach(s => out.push(_frFmt(s)));
  }
  return out.join('\n');
}
function _frDiagOpen() {
  if (_FR.box || !document.body) return;
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:6px;right:6px;top:6px;z-index:100000;max-height:42vh;overflow:auto;background:rgba(0,0,0,.82);color:#bff7b0;' +
    'font:10px/1.35 monospace;padding:6px 8px;border-radius:8px;white-space:pre-wrap;word-break:break-word;pointer-events:auto;touch-action:pan-y;';
  const pre = document.createElement('div');
  const bar = document.createElement('div');
  bar.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;margin-bottom:4px;position:sticky;top:0;';
  const mk = (txt, fn) => { const b = document.createElement('button'); b.textContent = txt; b.style.cssText = 'font:11px sans-serif;padding:3px 10px;border-radius:6px;border:1px solid #888;background:#222;color:#fff;'; b.addEventListener('click', e => { e.stopPropagation(); fn(b); }); b.addEventListener('touchend', e => e.stopPropagation(), { passive: true }); b.addEventListener('pointerdown', e => e.stopPropagation()); return b; };
  const title = document.createElement('span'); title.textContent = I18n.t('reader_diagTitle'); title.style.cssText = 'flex:1;color:#fff;font:bold 11px sans-serif;align-self:center;';
  bar.append(title,
    mk(I18n.t('reader_diagCopy'), b => { const t = _frReport(); const done = () => { b.textContent = I18n.t('reader_diagCopied'); setTimeout(() => { b.textContent = I18n.t('reader_diagCopy'); }, 1500); }; try { navigator.clipboard.writeText(t).then(done, done); } catch (_) { done(); } }),
    mk(I18n.t('reader_closeLabel'), () => _frDiagClose()));
  box.append(bar, pre);
  ['pointerdown', 'touchstart', 'touchmove', 'wheel', 'click'].forEach(ev => box.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
  document.body.appendChild(box);
  _FR.box = box;
  const upd = () => { try { pre.textContent = _frReport(); } catch (_) {} };
  upd(); _FR.boxTimer = setInterval(upd, 1000);
}
function _frDiagClose() {
  if (_FR.boxTimer) clearInterval(_FR.boxTimer);
  _FR.boxTimer = null;
  if (_FR.box) _FR.box.remove();
  _FR.box = null;
  try { localStorage.removeItem('cx_rd_diag'); } catch (_) {}
}
// v42.54: si otra pestaña apaga el diagnóstico de este dispositivo mientras el lector está abierto, la grabadora se detiene y el informe se cierra.
if (window.CxDiag) window.CxDiag.onOff(() => {
  try { if (_FR.timer) clearInterval(_FR.timer); _FR.timer = null; _FR.rec = null; _FR.prev = null; if (_FR.box) _frDiagClose(); } catch (_) {}
});

// ══════════════════════════════════════════════════════════════════════════
// RETOMAR LA LECTURA (v42.17)
//
// Alberto: «que se guarde en el dispositivo la última hoja leída con el reproductor, de modo que al volver a acceder, se
// acceda directamente a esta hoja. En caso de que la obra haya sido leída completamente, el acceso será a la primera hoja».
// Es el comportamiento habitual de los lectores: pdf.js guarda en localStorage la última página de cada documento y la
// recupera al reabrirlo; los lectores de libros y de cómics retoman la última página leída y, terminada la obra, vuelven a
// empezar por el principio. Registro propio y mínimo (no se ha copiado código de nadie).
//
//  · Dónde: localStorage del propio dispositivo (síncrono, así que no se pierde aunque Android cierre la pestaña justo
//    después de pasar de hoja; no se envía nada a ningún sitio). Una clave por obra, cx_rd_pos_<id de la obra>, con
//    { i: índice de la hoja, p: id de la hoja, t: instante }. El id permite seguir en LA MISMA hoja si el autor añade o
//    reordena hojas después; si esa hoja ya no existe se usa el índice. Al crear una clave nueva se podan las más antiguas
//    por encima de _RDPOS_MAX obras, para que el almacenamiento no crezca sin límite.
//  · Cuándo se guarda: en cada llegada a una hoja. _plOnArrive es el único punto por el que pasan los tres modos de
//    navegación (fijo, horizontal y vertical) y todas las vías (avanzar, retroceder, saltar, barra de hojas, scroll).
//  · Obra leída: se llega LEYENDO (de una hoja a la siguiente) a la última hoja o a los créditos. Entonces se borra el
//    registro y la próxima vez se abre por la hoja 1. Tampoco se guarda la hoja 1 (es la de siempre). Un salto directo al
//    final con la barra de hojas (mirar cómo acaba) no cuenta como haberla leído: al volver a otra hoja se guarda esa.
//    Una vez leída, repasar hacia atrás las últimas hojas no la «desleer»: sigue contando como leída hasta que se vuelve
//    a avanzar leyendo (p. ej. «Volver a leer» y pasar a la hoja 2).
//  · Cómo se abre: _plBoot/_plBootOffline calculan la hoja de inicio ANTES de cargar (RS._startIdx y RS.idx) y
//    _plBootFirst trae esa hoja la primera; startReader/_startScrollReader abren el lector en ella. La ventana de memoria
//    y el cargador (_plCursor) ya trabajan alrededor de RS.idx, así que quedan centrados en ella como si se hubiera
//    llegado navegando.
// ══════════════════════════════════════════════════════════════════════════
const _RDPOS_PFX = 'cx_rd_pos_', _RDPOS_MAX = 200;

function _rdPosKey() { return RS._workId ? _RDPOS_PFX + RS._workId : null; }
function _rdPosGet(key) {
  try {
    const o = JSON.parse(localStorage.getItem(key));
    return (o && typeof o === 'object') ? o : null;
  } catch (_) { return null; }
}
function _rdPosDrop(key) { if (!key) return; try { localStorage.removeItem(key); } catch (_) {} }
function _rdPosPut(key, idx) {
  const p = RS.panels[idx];
  try {
    const isNew = localStorage.getItem(key) === null;
    localStorage.setItem(key, JSON.stringify({ i: idx, p: (p && p.id) || null, t: Date.now() }));
    if (isNew) _rdPosPrune();
  } catch (_) {} // sin almacenamiento (modo privado, cuota…): el lector funciona igual, solo que sin recordar la hoja
}
function _rdPosPrune() {
  const all = [];
  for (let k = 0; k < localStorage.length; k++) {
    const name = localStorage.key(k);
    if (name && name.indexOf(_RDPOS_PFX) === 0) { const o = _rdPosGet(name); all.push({ name, t: (o && +o.t) || 0 }); }
  }
  if (all.length <= _RDPOS_MAX) return;
  all.sort((a, b) => a.t - b.t);
  for (let k = 0; k < all.length - _RDPOS_MAX; k++) _rdPosDrop(all[k].name);
}

// Hoja por la que abrir la obra: la guardada (por id de hoja y, si no, por índice) si queda entre la 2.ª y la penúltima;
// si no (sin registro, obra leída, hoja fuera de rango porque la obra ha cambiado) la 1.ª. Deja listo el seguimiento.
// RS.panels ya lleva la hoja de créditos al final (_plAddCredits).
function _rdPosInit() {
  const key = _rdPosKey();
  const n = RS.panels.filter(p => !p.isCredits).length;
  let start = 0;
  const rec = key ? _rdPosGet(key) : null;
  if (rec) {
    let k = -1;
    if (rec.p) k = RS.panels.findIndex(p => !p.isCredits && p.id === rec.p);
    if (k < 0 && Number.isInteger(rec.i)) k = rec.i;
    if (k > 0 && k < n - 1) start = k;
    else _rdPosDrop(key);                       // registro que ya no sirve (la obra ha cambiado): fuera
  }
  RS._rdPos = { key, n, prev: start, done: false };
  RS._startIdx = start;
  RS.idx = start;
  return start;
}

// Llegada a la hoja idx (la llama _plOnArrive). Ver el bloque de arriba.
function _rdPosArrive(idx) {
  const st = RS._rdPos;
  if (!st || !st.key) return;
  const prev = st.prev; st.prev = idx;
  if (idx >= st.n - 1) {                        // última hoja o créditos
    if (idx === prev + 1) st.done = true;       // llegó leyendo, desde la anterior: obra leída
    _rdPosDrop(st.key);
    return;
  }
  if (st.done && idx <= prev) { _rdPosDrop(st.key); return; } // obra ya leída: repasar hacia atrás no la deshace
  if (idx > prev) st.done = false;              // vuelve a avanzar leyendo: nueva lectura
  if (idx === 0) _rdPosDrop(st.key);
  else _rdPosPut(st.key, idx);
}

// Arranque común de loadWork/loadDraft/copia offline: la hoja de inicio «ya» (la 1 o la guardada, ver «RETOMAR LA LECTURA»;
// y logo/icono de créditos), con la barra de progreso de la pantalla de carga. RS.panels ya está montado (esqueletos + créditos).
async function _plBootFirst() {
  RS._arrDir = 'fwd';
  setLoadingMsg(I18n.t('reader_preparingImages'));
  setLoadingProgress(15, '');
  const onStage = st => setLoadingProgress(st === 'fetched' ? 55 : 90, '');
  const brand = _plPreloadBrand();
  let first = RS.panels[RS._startIdx || 0];
  if (!first || first.isCredits) first = RS.panels.find(p => !p.isCredits);
  try {
    await Promise.all([brand, first ? _plLoadNow(first, onStage) : Promise.resolve()]);
  } catch (e) {
    // La hoja guardada no se ha podido traer (datos dañados…): la obra no puede quedarse sin abrir por eso — se olvida el
    // registro y se abre por la hoja 1. Si falla la propia hoja 1 es un fallo de la obra o de la red, como siempre.
    if (!(RS._startIdx > 0)) throw e;
    _rdPosDrop(RS._rdPos && RS._rdPos.key);
    RS._startIdx = 0; RS.idx = 0; if (RS._rdPos) RS._rdPos.prev = 0;
    first = RS.panels.find(p => !p.isCredits);
    await Promise.all([brand, first ? _plLoadNow(first, onStage) : Promise.resolve()]);
  }
  setLoadingProgress(100, '');
}
// Obra de la red: esqueletos de todas las hojas a partir de la lista de la tabla panels.
async function _plBoot(panelRows, sbFetch) {
  RS._sbFetch = sbFetch;
  RS.panels = panelRows.map(_plSkeleton);
  RS._sourcePanels = new Array(RS.panels.length).fill(null); // se va rellenando hoja a hoja (ver _plParse)
  _plAddCredits();
  _rdPosInit(); // v42.17: hoja por la que se abre (la guardada o la 1)
  await _plBootFirst();
}
// Copia offline / archivo standalone: los datos ya están en memoria; solo falta prepararlos (hoja de inicio ya,
// el resto en segundo plano, igual que desde la red).
async function _plBootOffline(snapshotPanels) {
  RS.panels = snapshotPanels.map(_plSkeletonFromData);
  RS._sourcePanels = snapshotPanels; // copia limpia: _plSkeletonFromData clona las capas, esta no se toca
  RS._srcResident = true;            // v41.68: los datos de todas las hojas ya están aquí — al soltar una hoja se vuelve a clonar de esta copia (ver _plEvict)
  _plAddCredits();
  _rdPosInit(); // v42.17: hoja por la que se abre (la guardada o la 1)
  await _plBootFirst();
}

// sbGet / sbGetAuth: timeout de 12s con AbortController para evitar freeze en Android
// con conexión móvil inestable (patrón idéntico a _get() en supabase-client.js)
const _SB_TIMEOUT_MS = 12000;

async function sbGet(path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), _SB_TIMEOUT_MS);
  try {
    // cache:'no-store' — sin esto el navegador puede servir una respuesta
    // guardada de una visita anterior al mismo enlace, mostrando la obra
    // con páginas/animaciones desactualizadas aunque el autor ya la haya
    // vuelto a guardar.
    const res = await fetch(SUPABASE_URL + '/rest/v1/' + path, {
      headers: { 'apikey': SUPABASE_KEY, 'Authorization': 'Bearer ' + SUPABASE_KEY },
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error('Supabase ' + res.status);
    const txt = await res.text();      // v42.27: igual que res.json(), pero anotando lo que baja (libro de egress)
    _egNote(res.url, txt.length);
    return JSON.parse(txt);
  } catch(e) {
    clearTimeout(timer);
    if (e.name === 'AbortError') throw new Error('Timeout cargando obra (sin respuesta en ' + (_SB_TIMEOUT_MS/1000) + 's)');
    throw e;
  }
}

// sbGetAuth: usa el JWT del usuario autenticado si está disponible (necesario para leer borradores propios)
function _sbAuthHeaders() {
  try {
    const s = JSON.parse(localStorage.getItem('cs_session') || 'null');
    if (s && s.token) return { 'apikey': SUPABASE_KEY, 'Authorization': 'Bearer ' + s.token };
  } catch(e) {}
  return { 'apikey': SUPABASE_KEY, 'Authorization': 'Bearer ' + SUPABASE_KEY };
}
async function sbGetAuth(path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), _SB_TIMEOUT_MS);
  try {
    const res = await fetch(SUPABASE_URL + '/rest/v1/' + path, {
      headers: _sbAuthHeaders(),
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error('Supabase ' + res.status);
    const txt = await res.text();      // v42.27: igual que res.json(), pero anotando lo que baja (libro de egress)
    _egNote(res.url, txt.length);
    return JSON.parse(txt);
  } catch(e) {
    clearTimeout(timer);
    if (e.name === 'AbortError') throw new Error('Timeout cargando obra (sin respuesta en ' + (_SB_TIMEOUT_MS/1000) + 's)');
    throw e;
  }
}

// ── INICIAR ───────────────────────────────────────────────────
// ── Bezier sampling para trayectorias cerradas (reader) ────────────────────────────
// v38.06: toda la matemática de trayectoria/tiempo de esta sección ahora vive en
// js/anim-clock.js (AnimClock), cargado antes que este archivo — fuente ÚNICA
// compartida con el editor (visor interno + editor de trayectorias). Las
// funciones de aquí abajo se conservan con su nombre histórico como envoltorios
// finos porque tienen varios puntos de llamada en este mismo archivo. Antes de
// v38.06 esta sección era una copia independiente que había divergido del
// editor en dos puntos (_bezierSampleClosed sin el ajuste de esquina dura/
// alineación de origen, _pathPositionAt sin distinguir trayecto abierto de
// cerrado al llegar a t=1) — unificarla corrige ambos de raíz.
function _bezierSampleClosed(pts, numSamples) {
  return AnimClock.bezierSampleClosed(pts, numSamples);
}

function _pathPositionAt(points, closed, t, pw, ph) {
  return AnimClock.pathPositionAt(points, closed, t, pw, ph);
}

// Delta de rotación (grados), relativo a la tangente inicial (t=0) — idem editor.js
function _pathOrientDelta(points, closed, t, pw, ph) {
  return AnimClock.pathOrientDelta(points, closed, t, pw, ph);
}
// Grados extra de rotación de trayectoria a aplicar ahora al dibujar una capa
// v42.98 — extremo transparente («color → transparente»): g.a1 / g.a2 = opacidad del extremo (0..1; ausente = opaco). Mismo criterio que _edGradStop en js/editor.js
// (mantener en sync): el MISMO color con opacidad 0, no la palabra «transparent», que en un degradado de canvas pasaría por gris.
function _rdGradStop(c, a) {
  if (!Number.isFinite(a) || a >= 1 || typeof c !== 'string') return c;
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
  if (!m) return c;
  let h = m[1]; if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + (+Math.max(0, a).toFixed(3)) + ')';
}
// Degradado vectorial de shape/line (fillGradient = {type,c1,c2,angle,[a1,a2]}) — misma geometría
// que _edFillStyle en js/editor.js (mantener en sync). ctx con origen en el centro del objeto;
// w,h = bbox en px. Sin degradado válido devuelve el color plano (fillColor).
function _rdFillStyle(ctx, la, w, h) {
  const g = la.fillGradient;
  if (!g || (g.type !== 'linear' && g.type !== 'radial') || typeof g.c1 !== 'string' || typeof g.c2 !== 'string') return la.fillColor;
  let x0, y0, x1, y1;
  if (typeof g.x0 === 'number' && typeof g.y0 === 'number' && typeof g.x1 === 'number' && typeof g.y1 === 'number') {
    // línea guía dibujada por el usuario, en fracciones del bbox (0 = centro)
    x0 = g.x0 * w; y0 = g.y0 * h; x1 = g.x1 * w; y1 = g.y1 * h;
  } else if (g.type === 'radial') {
    x0 = 0; y0 = 0; x1 = Math.max(w, h, 1) / 2; y1 = 0;
  } else {
    const a = (g.angle || 0) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), L = Math.abs(w * dx) + Math.abs(h * dy);
    x0 = -dx * L / 2; y0 = -dy * L / 2; x1 = dx * L / 2; y1 = dy * L / 2;
  }
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 1) return _rdGradStop(g.c1, g.a1);
  const grad = g.type === 'radial' ? ctx.createRadialGradient(x0, y0, 0, x0, y0, len) : ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, _rdGradStop(g.c1, g.a1));
  grad.addColorStop(1, _rdGradStop(g.c2, g.a2));
  return grad;
}

function _layerPathRotDeg(la) {
  return (la && la._pathCurRotDeg != null) ? la._pathCurRotDeg : 0;
}

// Avanza el fotograma de UNA animación tipo APNG (fundido, repeticiones,
// parada al final, reinicio) — extraído tal cual de dentro de
// _readerGifTick para poder reutilizarlo, verbatim, tanto con capas de
// nivel superior como con animaciones insertadas DENTRO de un flujo de
// texto (richLines — ver _tdInsertGif en editor-textdoc.js). Petición
// explícita de Alberto: "el resto de opciones sí deben funcionar, tendrás
// que reutilizar código" — de ahí que sea una copia literal del bloque que
// ya existía (mismo nombre de variable panelChanged, ahora local a esta
// función, para no tener que reescribir ni una línea de la máquina de
// estados de dentro). La trayectoria (_motionPath) nunca se activa para una
// línea de richLines porque sencillamente no la tiene — _animMpSync sale
// false por sí solo, sin ningún caso especial que excluirla a propósito.
function _animTickOne(layer, now){
  let panelChanged = false;
  if (layer._animReady && layer._animFrames && layer._animFrames.length > 1) {
    const _animMpSync = layer._motionPath && (layer._motionCycles != null || AnimClock.seqMode(layer));   // v43.19: o en secuencia «antes / después»
    // Actualizar fade activo (fade-in / fade-out)
    if (layer._animFadeStart != null) {
      const _fp = Math.min((now - layer._animFadeStart) / (layer._animFadeDur || 300), 1);
      const _nat = layer.opacity !== undefined ? layer.opacity : 1;
      layer._animFadeOpacity = layer._animFadeDir === 'in' ? _fp * _nat : (1 - _fp) * _nat;
      if (_fp >= 1) {
        layer._animFadeStart = null;
        if (layer._animFadeDir === 'in') layer._animFadeOpacity = null; // restaurar opacidad natural
      }
      panelChanged = true;
    }
    // BUG CORREGIDO (v38.12 — Alberto: animación con trayectoria sincronizada
    // por ciclos que nunca llega a verse en el lector externo, aunque se
    // guarda y se ve bien en el visor interno): este bloque resuelve el
    // temporizador "_gcpStartDelay + _gcpInvisBeforeStart" (retardo de
    // inicio con la capa invisible mientras tanto, _animFadeOpacity=0
    // puesto por _resetPanelAnims). Antes, ese bloque vivía SOLO dentro de
    // la rama "else if (!layer._animLastTick)", que el `if (_animMpSync)`
    // de arriba saltaba por completo para cualquier capa en modo
    // sincronizado (trayectoria + _motionCycles) — así que una capa con
    // retardo+invisible-antes-de-empezar Y trayectoria sincronizada nunca
    // llegaba a restaurar su opacidad: se quedaba en _animFadeOpacity=0
    // para siempre, con independencia de la forma/posición de la
    // trayectoria (de ahí que cambiarla no cambiara nada). El visor interno
    // (editor.js) no tiene este fallo porque resuelve el retardo con un
    // setTimeout real (_startDelayTimer), independiente de si hay
    // trayectoria sincronizada o no. Arreglo: comprobar primero si la capa
    // sigue esperando su temporizador de inicio (!layer._animLastTick),
    // ANTES de mirar si está en modo sincronizado — así el temporizador se
    // resuelve siempre, y el modo sincronizado solo decide, después, si
    // hace falta avanzar fotogramas por su cuenta (no le corresponde,
    // los controla el motor de trayectoria más abajo).
    if (!layer._animLastTick) {
      // Esperar hasta que expire el temporizador de inicio
      if (layer._animStartAt && now >= layer._animStartAt) {
        layer._animLastTick = now;
        layer._animStartAt  = null;
        // Fade in si gcpInvisBeforeStart (inmediato si _gcpInvisGradual===false)
        if (layer._gcpInvisBeforeStart && layer._animFadeOpacity === 0) {
          if (layer._gcpInvisGradual === false) {
            layer._animFadeOpacity = null;
          } else {
            layer._animFadeStart = now;
            layer._animFadeDur   = 300;
            layer._animFadeDir   = 'in';
          }
        }
        panelChanged = true;
      }
    }
    else if (_animMpSync) { /* frame controlado por motor de path — ver más abajo */ }
    else {
    // Reinicio automático: si la animación está detenida y el plazo ha pasado, reiniciar
    if (layer._animStopped) {
      if (layer._gcpRestartDelay > 0 && layer._animRestartAt && now >= layer._animRestartAt) {
        layer._animStopped   = false;
        layer._animRestartAt = null;
        layer._animIdx       = 0;
        layer._animPlayCount = 0;
        if (layer._animOc && layer._animFrames && layer._animFrames.length) {
          AnimProc.blit(layer._animFrames[0], layer._animOc);   // v41.64: por instrucciones se pinta directo; APNG: putImageData
        }
        // Invisibilidad en inicio del nuevo ciclo (mismo comportamiento que _rStartPageAnims)
        if (layer._gcpInvisBeforeStart && (layer._gcpStartDelay || 0) > 0) {
          layer._animFadeOpacity = 0;
          layer._animFadeStart   = null;
          layer._animLastTick    = null; // suspender tick hasta que arranque
          layer._animStartAt     = now + layer._gcpStartDelay * 1000;
        } else {
          layer._animFadeOpacity = null; // restaurar opacidad natural
          layer._animLastTick    = now;
        }
        // Reiniciar la trayectoria sincronizada con la animación
        if (layer._motionPath && layer._motionPath.length >= 2) {
          const _hasStartDelay = layer._gcpInvisBeforeStart && (layer._gcpStartDelay || 0) > 0;
          layer._pathStartTime = _hasStartDelay ? null : now;
          delete layer._pathStopped;
          layer._pathCurX = layer.x || 0.5;
          layer._pathCurY = layer.y || 0.5;
          delete layer._pathCurRotDeg;
        }
        panelChanged = true;
      }
      // Si está detenida (con o sin restart) no avanzar frames
    } else {
    const _af = layer._animFrames[layer._animIdx];
    const _ad = (_af && _af.delay) || layer._gcpFrameDelay || 100;
    if (now - layer._animLastTick >= _ad) {
      const _stopAtEnd   = layer._gcpStopAtEnd   || false;
      const _repeatCount = layer._gcpRepeatCount || 0;
      let _nextIdx = layer._animIdx + 1;
      if (_nextIdx >= layer._animFrames.length) {
        layer._animPlayCount = (layer._animPlayCount || 0) + 1;
        if (_stopAtEnd || (_repeatCount > 0 && layer._animPlayCount >= _repeatCount)) {
          // Con interpolación circular y repeticiones finitas: volver al frame 0.
          // Con stopAtEnd: detener en el último frame (comportamiento explícito).
          const _circEnd = !_stopAtEnd && _repeatCount > 0 && (layer._gcpCircularEnd || false);
          _nextIdx = _circEnd ? 0 : layer._animFrames.length - 1;
          // Programar reinicio si hay delay configurado
          const _rd = layer._gcpRestartDelay || 0;
          if (_rd > 0) {
            layer._animStopped   = true;
            layer._animRestartAt = now + _rd * 1000;
          }
          // Fade out si gcpInvisAtEnd y reproducción finita (inmediato si _gcpInvisGradual===false)
          if (layer._gcpInvisAtEnd && _repeatCount > 0) {
            if (layer._gcpInvisGradual === false) {
              layer._animFadeOpacity = 0;
            } else {
              layer._animFadeStart = now;
              layer._animFadeDur   = 150;
              layer._animFadeDir   = 'out';
            }
            panelChanged = true;
          }
        } else {
          _nextIdx = 0; // loop infinito o más repeticiones
        }
      }
      layer._animIdx = _nextIdx;
      AnimProc.blit(layer._animFrames[_nextIdx], layer._animOc);   // v41.64
      // AUTOCORRECCIÓN (v38.21) — mismo criterio que el bloque GIF de
      // arriba: sumar el delay ideal en vez de resetear a 'now', salvo
      // que el retraso ya sea grande. No aplica al reinicio tras parada
      // (líneas ~1652-1669 más arriba), que ancla a 'now' correctamente
      // porque ahí sí empieza una secuencia nueva tras un hueco real.
      layer._animLastTick = (now - layer._animLastTick > _ad * 2) ? now : layer._animLastTick + _ad;
      panelChanged = true;
    }
    } // end else (!_animStopped)
    } // end else (!_animMpSync)
  }
  return panelChanged;
}

// v43.19 — Un paso del lector para una animación (o el recorrido de su conjunto) en modo «antes / después de trayectoria»: réplica de
// _edViewerSeqStep (editor.js) — mantener sincronizadas. Todo sale de AnimClock.seqEval(t), t = ms desde que se llegó a la hoja
// (layer._seqT0, lo fija _resetPanelAnims). layer = capa que se atiende; ldr = la animación líder del conjunto. true = hay que repintar.
function _rSeqStep(panel, pi, layer, ldr, now) {
  if (layer._seqDone) return false;                   // todo terminado y ya pintado
  const sp = AnimClock.seqParams(layer, ldr);
  if (!sp) return false;
  if (layer._seqT0 == null) layer._seqT0 = now;
  const r = AnimClock.seqEval(sp, now - layer._seqT0);
  let upd = false;
  if (layer._gifReady && layer._gifFrames && layer._gifOc && r.frame !== layer._gifIdx) {
    layer._gifIdx = r.frame;
    layer._gifOc.getContext('2d').putImageData(layer._gifFrames[r.frame].imageData, 0, 0);
    upd = true;
  }
  if (layer._animReady && layer._animFrames && layer._animOc && r.frame !== layer._animIdx) {
    layer._animIdx = r.frame;
    AnimProc.blit(layer._animFrames[r.frame], layer._animOc);
    upd = true;
  }
  const want = (r.fade == null) ? null : r.fade * (layer.opacity !== undefined ? layer.opacity : 1);
  if (want !== (layer._animFadeOpacity == null ? null : layer._animFadeOpacity)) { layer._animFadeOpacity = want; upd = true; }
  if (layer === ldr) {
    if (r.pathStopped) layer._pathStopped = true; else delete layer._pathStopped;
    const { pw, ph } = _panelDims(pi);
    const closed = layer._motionPathClosed || false;
    const pos = _pathPositionAt(layer._motionPath, closed, r.relT, pw, ph);
    if (pos) {
      const ang = layer._motionPathOrient ? _pathOrientDelta(layer._motionPath, closed, r.relT, pw, ph) : null;
      if (AnimClock.applyPathOffset(panel.layers, layer, AnimClock.mpMemberIdxs(panel.layers, layer), pos, ang, pw, ph)) upd = true;
    }
  }
  if (r.done) layer._seqDone = true;
  return upd;
}

// ── Animación GIF en el reproductor ─────────────────────────────────────────
function _readerGifTick() {
  const now = Date.now();
  // v41.68 — solo se anima lo que se puede ver: la hoja actual y, en modo scroll y mientras se desliza, sus contiguas (que asoman). Antes se avanzaban y repintaban las animaciones de TODAS las hojas ya visitadas aunque no se vieran
  // (trabajo y memoria de lienzo gastados cada fotograma). Si lo visible no tiene nada que animar, el reloj se detiene
  // y vuelve a arrancar solo al llegar a una hoja con animaciones (_resetPanelAnims / _plOnReady → _ensureGifLoop).
  const _tr = _plTickRange(RS.idx), _tLo = _tr[0], _tHi = _tr[1];
  let _tLive = false;
  for (let k = _tLo; k <= _tHi; k++) { if (_plHasAnimated(RS.panels[k])) { _tLive = true; break; } }
  if (!_tLive) { RS._gifLoopOn = false; return; }
  // v42.10 — espera de animaciones hasta que el usuario gira el teléfono (js/orient-lock.js): el reloj sigue vivo pero NO avanza
  // nada (fotogramas, trayectorias, temporizadores de inicio). Al soltarse la espera, _resetPanelAnims las arranca desde el principio.
  if (_RO.hold) { requestAnimationFrame(_readerGifTick); return; }
  // v41.78: un fotograma nativo que llegó tarde (AnimNative.onLate) se acaba de pintar en su lienzo: redibujar lo visible.
  const _lateDirty = !!RS._animDirty; RS._animDirty = false;
  RS.panels.forEach((panel, pi) => {
    if (pi < _tLo || pi > _tHi) return;
    // v41.78: una hoja que aún se está cargando (sus capas ya están parseadas pero no decodificadas) NO se anima: su temporizador de
    // trayectorias y sus fotogramas se arman al quedar lista (_plOnReady → _resetPanelAnims). Antes el hilo bloqueado por la
    // decodificación síncrona lo ocultaba; con decodificación fuera del hilo principal el reloj corre mientras carga y adelantaba la trayectoria.
    if (panel._st && panel._st !== 'ready') return;
    if (panel._unarmed) return;   // v43.27: hoja aparcada (llegada sin armar): se ve en su estado inicial y nada corre hasta que se arme (_rArmPanel)
    let panelChanged = _lateDirty;
    (panel.layers || []).forEach(layer => {
      // GIF importado (el ticker se suspende si el motion path con ciclos controla el frame)
      if (layer._gifReady && layer._gifFrames && layer._gifOc) {
        const _gifMpSync = layer._motionPath && layer._motionCycles != null;
        if (!_gifMpSync) {
          if (!layer._gifLastTick) return;
          const frame = layer._gifFrames[layer._gifIdx];
          const _gd = frame.delay || 100;
          if (now - layer._gifLastTick >= _gd) {
            layer._gifIdx = (layer._gifIdx + 1) % layer._gifFrames.length;
            layer._gifOc.getContext('2d').putImageData(layer._gifFrames[layer._gifIdx].imageData, 0, 0);
            // AUTOCORRECCIÓN (v38.21 — auditoría de tiempos pedida por Alberto):
            // sumar el delay IDEAL al último tick en vez de resetear a 'now' —
            // así un tick que llega unos ms tarde (normal, la comprobación solo
            // corre una vez por frame de pantalla) no desplaza el origen de
            // todos los fotogramas siguientes con él. Si el retraso ya es
            // grande (pestaña en segundo plano, etc.) se resincroniza a 'now'
            // en vez de intentar recuperar de golpe varios fotogramas seguidos.
            layer._gifLastTick = (now - layer._gifLastTick > _gd * 2) ? now : layer._gifLastTick + _gd;
            panelChanged = true;
          }
        }
      }
      // APNG: tick con delay real (fundido, repeticiones, parada, reinicio) —
      // extraído a _animTickOne (ver más abajo) para poder reutilizarlo tal
      // cual con animaciones insertadas DENTRO de un flujo de texto (ver el
      // bucle sobre layer.richLines unas líneas más abajo) — petición
      // explícita de Alberto: "el resto de opciones sí deben funcionar,
      // tendrás que reutilizar código". La trayectoria (_motionPath) nunca
      // se activa aquí porque las líneas de richLines simplemente no la
      // tienen — _animMpSync sale false por sí solo dentro de _animTickOne,
      // sin necesitar ningún caso especial para excluirla.
      if (_animTickOne(layer, now)) panelChanged = true;
      // Animaciones insertadas DENTRO de un flujo de texto (ver _tdInsertGif
      // en editor-textdoc.js) — misma función _animTickOne, una vez por
      // cada línea de richLines que tenga su propia animación decodificada
      // (ver la precarga, más arriba en este archivo).
      if (layer.type === 'text' && Array.isArray(layer.richLines)) {
        layer.richLines.forEach(rl => { if (_animTickOne(rl, now)) panelChanged = true; });
      }
      // Frame sincronizado al path respetando el comportamiento de la animación
// ── Sincronización trayectoria↔animación respetando pausas por frame (T) ──────
// v38.06: delegan en AnimClock (js/anim-clock.js) — misma fuente que
// _edLayerCumTimeMs/_edApplyHoldFreeze/_edMpSyncFrame en
// editor.js. Antes de v38.06 esta era una copia independiente del reader.
function _rLayerCumTimeMs(layer, totalF) {
  return AnimClock.layerCumTimeMs(layer, totalF);
}
function _rApplyHoldFreeze(cumTime, totalF, holds, cycles, pathFrac01) {
  return AnimClock.applyHoldFreeze(cumTime, totalF, holds, cycles, pathFrac01);
}
// v42.21: animOnce = «Animación → Ejecutar una sola vez» (_motionAnimOnce), ver AnimClock.mpOnceFrame.
function _rMpSyncFrame(rawT, cycles, totalF, stopAtEnd, repeatCnt, pathEnd, circularEnd, cumTime, holds, animOnce) {
  return AnimClock.mpSyncFrame(rawT, cycles, totalF, stopAtEnd, repeatCnt, pathEnd, circularEnd, cumTime, holds, animOnce);
}

// ── Trayectoria de animación (motion path) — velocidad por ciclos o px/s ────
      if (layer._motionPath && layer._motionPath.length >= 2) {
        // Solo procesar la trayectoria del panel activo. Los paneles no visibles no
        // deben acumular tiempo ni llegar a _pathStopped mientras el usuario no los lee.
        // La trayectoria arranca de cero cada vez que _resetPanelAnims es llamado al
        // navegar a ese panel.
        if (pi !== RS.idx) return;
        // v43.19 — conjunto (grupo / multiselección vinculada) con una animación: la animación LÍDER lleva el tiempo y mueve a todo el
        // conjunto; los miembros que no son animación no se mueven por su cuenta (antes arrancaban solos y se pisaban con la animación).
        // «Ejecutar antes / después de trayectoria»: AnimClock.seqEval (réplica de _edViewerSeqStep, editor.js).
        const _ldrR = AnimClock.mpLeader(panel.layers, layer, _rMpIsAnim);
        if (_ldrR && _ldrR !== layer && !_rMpIsAnim(layer)) return;
        if (_ldrR && AnimClock.seqMode(_ldrR)) { if (_rSeqStep(panel, pi, layer, _ldrR, now)) panelChanged = true; return; }
        if (!layer._pathStartTime) {
          // Esperar al temporizador de inicio junto con la animación
          if (layer._animStartAt && now < layer._animStartAt) return;
          // v43.19: y al temporizador de la trayectoria de la animación (_pathDueAt): arrancan juntas a la hora MAYOR de los dos
          layer._pathStartTime = Math.max(now, layer._pathDueAt || 0);
        }
        // Congelar trayectoria durante el periodo de espera del reinicio.
        // _animRestartAt indica que la animación está esperando para reiniciarse;
        // el path también debe esperar para reiniciarse sincrónicamente (FIX6).
        if (layer._animRestartAt) return;
        const { pw: _mpPw, ph: _mpPh } = _panelDims(pi);
        // _pathStartTime puede estar en el futuro (Temporizador de la trayectoria, ver
        // _rMpDelayMs): mientras tanto el progreso es 0 → el objeto espera en su punto de
        // salida (ya orientado, si gira según la trayectoria) en vez de saltar al empezar.
        const _mpElapsed = Math.max(0, now - layer._pathStartTime) / 1000;
        const _mpClosed  = layer._motionPathClosed || false;
        // v41.58 — primer punto anclado al origen (AnimClock.pinOrigin), igual que en
        // pathPositionAt: la longitud de arco y la posición deben salir del mismo trazado.
        const _mpSrcPts  = AnimClock.pinOrigin(layer._motionPath);
        const _mpPts     = (_mpClosed && _mpSrcPts.length >= 3)
          ? _bezierSampleClosed(_mpSrcPts, 200)
          : (_mpClosed ? [..._mpSrcPts, _mpSrcPts[0]] : _mpSrcPts);
        let _mpTotalPx = 0;
        for (let _i = 1; _i < _mpPts.length; _i++)
          _mpTotalPx += Math.hypot((_mpPts[_i].x - _mpPts[_i-1].x) * _mpPw,
                                   (_mpPts[_i].y - _mpPts[_i-1].y) * _mpPh);
        if (_mpTotalPx < 1) _mpTotalPx = 1;
        // Calcular duración del ciclo de animación (ms) — usa el tiempo acumulado
        // real (_rLayerCumTimeMs), que respeta las pausas por frame (T); antes
        // multiplicaba frames × delay uniforme, ignorándolas.
        // _gcpLayersData.length = nº de capas GCP (NO de frames) → no usar para duración
        let _mpTF = AnimClock.layerTotalFrames(layer);
        const _mpCumTime = _mpTF > 0 ? _rLayerCumTimeMs(layer, _mpTF) : null;
        const _mpCycleDurMs = _mpCumTime ? _mpCumTime[_mpTF] : 0;
        // Si es animada y tiene ciclos definidos → duración = ciclos × duración_ciclo
        // Si no → fallback a velocidad en px/s (comportamiento legado)
        const _mpRawT = (_mpCycleDurMs > 0 && layer._motionCycles != null)
          ? _mpElapsed / (layer._motionCycles * _mpCycleDurMs / 1000)
          : (_mpElapsed * (layer._motionSpeed || 100)) / _mpTotalPx;
        // ── Scrubbing: frame sincronizado al path, respetando comportamiento anim ────
        if (_mpCycleDurMs > 0 && layer._motionCycles != null && _mpTF > 0) {
          const _mpSyncF = _rMpSyncFrame(
            _mpRawT, layer._motionCycles, _mpTF,
            layer._gcpStopAtEnd || false,
            layer._gcpRepeatCount || 0,
            layer._motionPathEnd || 'restart',
            layer._gcpCircularEnd || false,
            _mpCumTime, layer._gcpFrameHolds,
            !!layer._motionAnimOnce   // v42.21: «Animación → Ejecutar una sola vez»
          );
          if (layer._gifReady && layer._gifFrames && layer._gifOc && _mpSyncF !== layer._gifIdx) {
            layer._gifIdx = _mpSyncF;
            layer._gifOc.getContext('2d').putImageData(layer._gifFrames[_mpSyncF].imageData, 0, 0);
            panelChanged = true;
          }
          if (layer._animReady && layer._animFrames && layer._animOc && _mpSyncF !== layer._animIdx) {
            layer._animIdx = _mpSyncF;
            AnimProc.blit(layer._animFrames[_mpSyncF], layer._animOc);   // v41.64
            panelChanged = true;
          }
          // BUG CORREGIDO (ver el comentario extenso en _edViewerMpTick,
          // editor.js — misma función, implementación paralela para el
          // lector externo, mismo hueco): "Invisibilidad → Al final"
          // (layer._gcpInvisAtEnd) solo estaba conectada en la rama NO
          // sincronizada (más abajo, "else" de _animMpSync) — para una capa
          // con trayectoria sincronizada esa rama nunca se alcanza, así que
          // nunca llegaba a desvanecerse al agotar las repeticiones. Mismo
          // criterio de "terminado" que usa _rMpSyncFrame internamente
          // (ciclos de ANIMACIÓN completos, deliberadamente independiente de
          // si el recorrido en sí ya se ha detenido).
          const _mpRepeatCntR = layer._gcpRepeatCount || 0;
          if (_mpRepeatCntR > 0 && (_mpRawT * layer._motionCycles) >= _mpRepeatCntR && layer._gcpInvisAtEnd && !layer._mpInvisTriggered) {
            layer._mpInvisTriggered = true;
            if (layer._gcpInvisGradual === false) {
              layer._animFadeOpacity = 0;
            } else {
              layer._animFadeStart = now;
              layer._animFadeDur   = 150;
              layer._animFadeDir   = 'out';
            }
            panelChanged = true;
          }
        }
        const _mpEndB    = layer._motionPathEnd   || 'restart';
        const _mpAcl     = layer._motionPathAccel || 'none';
        const _isSyncMR  = _mpCycleDurMs > 0 && layer._motionCycles != null;
        // Congela la fracción cruda (antes de easing) durante las pausas por frame.
        const _rFreeze = f => _mpCumTime ? _rApplyHoldFreeze(_mpCumTime, _mpTF, layer._gcpFrameHolds, layer._motionCycles, f) : f;
        if (_mpEndB === 'stop' && layer._pathStopped) {
          panelChanged = true;
        } else {
          // v38.06: fase de la trayectoria (stop/rewind/restart → relT con
          // easing) — ver AnimClock.pathPhaseAt (js/anim-clock.js), misma
          // fuente que el visor interno y el editor de trayectorias. El
          // recorrido SIEMPRE se detiene tras una sola vuelta completa
          // (rawT>=1) en modo 'stop', sea cual sea el nº de repeticiones de
          // la animación (dos contadores independientes).
          // v42.21 — «Animación → Ejecutar una sola vez»: las pausas T se aplican en el dominio del tiempo hasta que la
          // animación termina (ver AnimClock.onceWarpRawT); el resto del recorrido no cambia.
          const _rOnce   = _isSyncMR && !!layer._motionAnimOnce && !!_mpCumTime;
          const _mpPathRaw = _rOnce
            ? AnimClock.onceWarpRawT(_mpRawT, layer._motionCycles, _mpCumTime, _mpTF, layer._gcpFrameHolds, !!layer._gcpStopAtEnd, layer._gcpRepeatCount || 0)
            : _mpRawT;
          const _mpPhase = AnimClock.pathPhaseAt(_mpPathRaw, _mpEndB, _mpAcl, _isSyncMR && !_rOnce, _rFreeze);
          const _mpRelT = _mpPhase.relT;
          const _mpPos  = _pathPositionAt(layer._motionPath, _mpClosed, _mpRelT, _mpPw, _mpPh);
          if (_mpPhase.justStopped) {
            layer._pathStopped = true;
            // En sync mode: programar reinicio (el mecanismo _animRestartAt de FIX6 lo gestiona)
            if (_isSyncMR && layer._gcpRestartDelay > 0 && !layer._animRestartAt) {
              layer._animStopped   = true;
              layer._animRestartAt = now + layer._gcpRestartDelay * 1000;
            }
          }
          if (_mpPos) {
            const _mpAngleDegR = layer._motionPathOrient
              ? _pathOrientDelta(layer._motionPath, _mpClosed, _mpRelT, _mpPw, _mpPh)
              : null;
            const _mpGidxsR = AnimClock.mpMemberIdxs(panel.layers, layer);   // v43.19: grupo + multiselección vinculada (_mpLink)
            // AnimClock.applyPathOffset: misma función que usa el visor interno
            // y el editor de trayectorias — mueve el objeto suelto o, si forma
            // parte de un grupo, a TODOS sus compañeros (con o sin orientación
            // automática).
            AnimClock.applyPathOffset(panel.layers, layer, _mpGidxsR, _mpPos, _mpAngleDegR, _mpPw, _mpPh);
          }
          panelChanged = true;
        }
      }
    });
    if (panelChanged) {
      // Modo fixed: redibujar si es el panel activo
      if (pi === RS.idx && RS.ctx) { _render(); }
      // Modo scroll: redibujar en el canvas del slide (no si estamos en créditos)
      else if (panel._scrollCtx && !RS.isCredits) {
        const _sc = RS.idx; RS.idx = pi;
        const _sctx = RS.ctx; RS.ctx = panel._scrollCtx;
        _pageNavSuppressUpdate = true;
        _render();
        _pageNavSuppressUpdate = false;
        RS.idx = _sc; RS.ctx = _sctx;
      }
    }
  });
  requestAnimationFrame(_readerGifTick);
}

// ── FUENTES: detección y carga forzosa antes del primer dibujado ──────
// BUG CORREGIDO — Alberto: "alguna obra no se puede leer correctamente
// online en un dispositivo que no contiene las fuentes utilizadas".
//
// Causa real (confirmada en la documentación del propio CSS Font Loading
// API, MDN): document.fonts.ready "se cumple cuando terminan de cargar
// TODAS LAS FUENTES USADAS" — pero una fuente @font-face no se considera
// "usada" hasta que algo la solicita de verdad, y el texto en canvas
// (ctx.font + fillText) no siempre dispara esa solicitud a tiempo antes de
// la propia llamada que lo dibuja: la primera vez se pinta con la fuente
// de reserva del sistema, y como el canvas es un mapa de bits ya no se
// vuelve a redibujar solo cuando la fuente real termina de llegar — queda
// "grabado" mal para siempre en ese dispositivo. Por eso el fallo dependía
// del dispositivo: variaba según si esa fuente concreta ya estaba cacheada
// de una visita anterior a comxow.com o no.
//
// Solución: en vez de esperar pasivamente a document.fonts.ready, se
// detectan las fuentes que la obra usa de verdad (recorriendo capas de
// texto/bocadillo y texto enriquecido) y se solicita su carga de forma
// EXPLÍCITA con document.fonts.load() antes del primer _render().

// No se intenta replicar aquí toda la cadena de prioridades que usa el
// motor de dibujado (t.fontFamily || bl.fontFamily || 'Patrick Hand', etc.)
// — más simple y más seguro recoger CUALQUIER valor de fuente presente en
// cualquiera de los campos donde puede aparecer, y cargarlos todos: como
// mucho se solicita alguna fuente de más que quede sobreescrita por otro
// campo con más prioridad, nunca se deja de cargar la que de verdad haga
// falta por no haber replicado bien esa cadena.
function _scanUsedFonts(panels) {
  const fonts = new Set();
  const _add = v => { if (v && typeof v === 'string' && v.trim()) fonts.add(v.trim()); };
  const _scanTextish = obj => {
    if (!obj) return;
    _add(obj.font_family);
    _add(obj.fontFamily);
    _add(obj.richFontFamily);
    if (Array.isArray(obj.richLines)) {
      obj.richLines.forEach(line => {
        (line.runs || []).forEach(r => { if (!r.mono) _add(r.fontFamily); });
      });
    }
  };
  let hasAnyText = false;
  (panels || []).forEach(panel => {
    (panel.texts || []).forEach(t => { hasAnyText = true; _scanTextish(t); });
    (panel.layers || []).forEach(l => {
      if (l.type === 'bubble' || l.type === 'text') { hasAnyText = true; _scanTextish(l); }
    });
  });
  // Cubrir los valores por defecto del motor de dibujado (_drawBubble,
  // _richFontStr) para cuando una capa de texto no especifica fuente
  // explícita — no se puede saber sin repetir toda la cadena de fallback si
  // ALGUNA capa concreta cae en el valor por defecto, así que si hay
  // cualquier texto en la obra se cargan también los dos por si acaso.
  if (hasAnyText) { fonts.add('Patrick Hand'); fonts.add('Lora'); }
  return [...fonts];
}

// ── Fuentes de Google Fonts bajo demanda (comxow-storage-worker) ──────────
// Misma lógica que en js/editor.js (_cxLoadExternalFont) — ver su comentario
// allí para el porqué completo. Aquí solo se CARGAN fuentes ya cacheadas,
// nunca se dispara una descarga nueva desde el lector (eso solo lo hace el
// buscador del editor, con sesión).
const _CX_FONTS_WORKER = 'https://comxow-storage-worker.albertobicho.workers.dev';
const _CX_BUILTIN_FONTS = new Set([
  'Bangers','Bebas Neue','Bungee Outline','Comic Neue','Lora','Nunito',
  'Oswald','Patrick Hand','Permanent Marker','Press Start 2P','Arial','Verdana',
]);
function _cxFontSlug(family) {
  return String(family || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
const _CX_FONT_VARIANTS = [
  { tag: '400',       weight: '400', style: 'normal' },
  { tag: '700',       weight: '700', style: 'normal' },
  { tag: '400italic', weight: '400', style: 'italic' },
  { tag: '700italic', weight: '700', style: 'italic' },
];
async function _cxLoadExternalFont(family) {
  if (!family || _CX_BUILTIN_FONTS.has(family)) return;
  if (!('fonts' in document) || typeof FontFace !== 'function') return;
  // Ver el comentario largo en la misma función de js/editor.js: check()
  // devuelve true para cualquier familia sin FontFace asociado, así que no
  // sirve para detectar "aún no cargada" — se comprueba el propio conjunto.
  const _already = [...document.fonts].some(f => f.family.replace(/^['"]|['"]$/g, '') === family && f.status === 'loaded');
  if (_already) return;
  const slug = _cxFontSlug(family);
  if (!slug) return;
  await Promise.all(_CX_FONT_VARIANTS.map(async v => {
    try {
      const url = `${_CX_FONTS_WORKER}/fonts/${slug}/${v.tag}.woff2`;
      const face = new FontFace(family, `url("${url}")`, { weight: v.weight, style: v.style });
      const loaded = await face.load();
      document.fonts.add(loaded);
    } catch(e) { /* variante inexistente o aún no cacheada — normal, se ignora */ }
  }));
}

async function _ensureFontsLoaded(panels) {
  if (!document.fonts) return; // navegador sin CSS Font Loading API — degradar sin bloquear
  const names = _scanUsedFonts(panels);
  if (!names.length) return;
  // Por cada fuente detectada, pedir las 4 combinaciones de peso/estilo
  // (normal, negrita, cursiva, negrita cursiva) — igual que hace el editor
  // interno para esta misma lista de fuentes (ver EditorView_init,
  // _edFontVariants). Una capa con negrita/cursiva activa dispara una regla
  // @font-face DISTINTA de la variante normal; pedir solo "16px FontName"
  // no garantiza que esa variante concreta llegue a tiempo.
  // Las que NO estén entre las autoalojadas de typefaces.css (elegidas desde el
  // buscador de Google Fonts del editor) no tienen ninguna regla @font-face
  // estática que cargar — se piden aparte con _cxLoadExternalFont, que
  // construye su propio FontFace apuntando al worker.
  const specs = [];
  const externalNames = [];
  names.forEach(name => {
    if (!_CX_BUILTIN_FONTS.has(name)) { externalNames.push(name); return; }
    const fam = name.includes(' ') ? '"' + name + '"' : name;
    specs.push('400 16px ' + fam);
    specs.push('700 16px ' + fam);
    specs.push('400 italic 16px ' + fam);
    specs.push('700 italic 16px ' + fam);
  });
  try {
    await Promise.all([
      // .load() no debe hacer fallar todo el arranque si UNA combinación en
      // concreto no existe o no llega a cargar (p.ej. nombre mal escrito
      // por el autor, o una variante que esa fuente no tiene) — se ignora
      // ese caso puntual y se sigue con las demás.
      ...specs.map(spec => document.fonts.load(spec).catch(() => {})),
      ...externalNames.map(name => _cxLoadExternalFont(name).catch(() => {})),
    ]);
  } catch(_) {}
  // Verificación final de conjunto — normalmente ya resuelto por las cargas
  // explícitas de arriba, pero cubre cualquier otra fuente que sí se haya
  // llegado a "usar" por otra vía mientras tanto.
  try { await document.fonts.ready; } catch(_) {}
}

function startReader() {
  document.getElementById('loadingScreen').classList.add('hidden');
  document.getElementById('readerApp').classList.remove('hidden');

  _setupPageNavBar();
  _setupOfflineBtn();
  // v41.78 — Alberto: «Cuando se acceda a la primera, debe aparecer superpuesta una barra de carga y no permitirse pasar a la
  // siguiente hoja hasta que esté cargada»: al abrir, la barra se ve en cuanto la contigua no está lista (sin espera de cortesía).
  _LB.force = true;
  try { if (window.AnimNative) AnimNative.setLate(() => { RS._animDirty = true; _ensureGifLoop(); }); } catch (_) {}

  // Arrancar loop de animación GIF si hay alguno en las hojas ya cargadas — con la carga progresiva
  // (v41.52) en este punto solo está lista la hoja de inicio (la 1 o, v42.17, la guardada: RS._startIdx); las hojas
  // que se cargan después arrancan el reloj por su cuenta si traen animaciones (_plOnReady → _ensureGifLoop).
  const _s0 = RS._startIdx || 0;
  const _hasGifs = RS.panels.some(p => _plHasAnimated(p));
  if (_hasGifs) {
    _resetPanelAnims(_s0); // inicializar animaciones de la hoja de inicio
    _ensureGifLoop();
  }

  if (RS.navMode === 'horizontal' || RS.navMode === 'vertical') {
    _startScrollReader();
    _plBarUpdate();
    return;
  }

  // ── Modo fixed (original) ──
  RS.canvas = document.getElementById('readerCanvas');
  RS.ctx    = RS.canvas.getContext('2d');
  RS.idx    = _s0;
  RS.textStep = _initTextStep(_s0);

  _resizeCanvas();
  // v41.52: la hoja de inicio ya está lista y con sus fuentes cargadas (_plLoadNow) — primer dibujado directo.
  // Las fuentes de cada hoja posterior se cargan al prepararla, antes de pasar a «lista».
  _render();
  _showControls();
  _setupControls();
  requestAnimationFrame(_positionBtns);

  RS.resizeFn = () => { _resizeCanvas(); _render(); };
  setTimeout(() => window.addEventListener('resize', RS.resizeFn), 300);

  const isTouch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  const msg = isTouch
    ? I18n.t('reader_navTouchFixed')
    : I18n.t('reader_navKeyboardFixed');
  _readerToast(msg, 4000);
  _plBarUpdate();
}

// ── MODO SCROLL (horizontal / vertical) ──────────────────────
//
// Igual que el HTML de referencia:
//   - Un canvas por ESTADO (panel×textStep) dentro de su slide
//   - flex: 0 0 100% + scroll-snap → el navegador anima el deslizamiento
//   - Al llegar a un estado nuevo se detecta por evento scroll
//   - Teclado PC: scrollIntoView al estado siguiente/anterior
//
// RS.scrollMap[i] = { panelIdx, textStep }
// ─────────────────────────────────────────────────────────────

function _startScrollReader() {
  const isH = RS.navMode === 'horizontal';
  const vw = window.innerWidth, vh = window.innerHeight;

  // Ocultar canvas del modo fixed
  const fixedCanvas = document.getElementById('readerCanvas');
  if (fixedCanvas) fixedCanvas.style.display = 'none';

  // Configurar contenedor — overflow NUNCA se toca después de aquí
  const container = document.getElementById('scrollReader');
  container.style.display = 'flex'; // necesario: #scrollReader{display:none} supera la clase
  container.className = isH ? 'scroll-reader scroll-h' : 'scroll-reader scroll-v';
  container.innerHTML = '';

  // ── Construir slides: uno por panel ──
  const _canvases = [];
  // v41.68: solo las hojas cercanas a la de inicio tienen su lienzo a tamaño real; el resto nace encogido (ver _plSlideShrink)
  // v42.17: la hoja de inicio es la guardada (RS._startIdx, ver «RETOMAR LA LECTURA») o, si no hay, la 1 (= el comportamiento de siempre)
  const _s0 = RS._startIdx || 0;
  const _L0 = _plWinActive() ? _plLimits() : null;
  const _full0 = pi => !_L0 || (pi <= _s0 + _L0.ahead + 1 && pi >= _s0 - _L0.behind - 1);

  RS.panels.forEach((panel, pi) => {
    const { pw, ph } = _panelDims(pi);
    const scale = _capScaleTabletPC(Math.min(vw / pw, vh / ph), vw, vh);

    const slide = document.createElement('div');
    slide.className = 'rs-slide';
    slide.style.width  = vw + 'px';
    slide.style.height = vh + 'px';
    // Hoja con restricción direccional (con botón propio, o destino de un
    // salto — ver más abajo _panelHasNavButton/_panelIsJumpTarget): impedir
    // que un gesto rápido/enérgico la "salte" por encima durante el fling de
    // scroll-snap nativo, sea cual sea el sentido que tenga bloqueado. Sin
    // esto, el fling puede pasar de largo por esta hoja hacia otra más allá,
    // y el listener 'scroll' de más abajo corrige la posición A POSTERIORI
    // (rebote) mientras el fling nativo, que sigue en marcha, insiste en
    // seguir moviéndose — de ahí el temblor/parpadeo que reportó Alberto.
    // `scroll-snap-stop:always` resuelve esto a nivel nativo: el propio
    // navegador se ve obligado a parar en esta hoja aunque el gesto sea muy
    // rápido, sin necesidad de ninguna corrección por JS después del hecho.
    // No afecta a saltos programáticos exactos (`container.scrollTo({left/
    // top: destino})`, usados por el slider de hojas y por los botones de
    // autor vía _rGoToPanel) — ver MDN/spec: scroll-snap-stop solo entra en
    // juego en desplazamientos por inercia ("fling"), no en saltos directos.
    // v41.78: con el bloqueo de paso, TODAS las hojas paran el fling (una hoja por gesto): un gesto enérgico no puede saltarse la
    // siguiente —que quizá aún se está cargando— y caer en otra más lejana (ver _plGateClosed).
    if (_plGateOn() || _panelHasNavButton(panel) || _panelIsJumpTarget(pi)) slide.style.scrollSnapStop = 'always';

    const canvas = document.createElement('canvas');
    canvas.width  = _full0(pi) ? pw : 1;
    canvas.height = _full0(pi) ? ph : 1;
    canvas.style.width  = Math.round(pw * scale) + 'px';
    canvas.style.height = Math.round(ph * scale) + 'px';
    canvas.style.pointerEvents = 'none';

    slide.appendChild(canvas);
    container.appendChild(slide);
    _canvases.push(canvas);
    // Guardar ctx para que _readerGifTick pueda redibujar en modo scroll
    RS.panels[pi]._scrollCtx = canvas.getContext('2d');
    if (!_full0(pi)) { RS.panels[pi]._scrollCtx.fillStyle = '#ffffff'; RS.panels[pi]._scrollCtx.fillRect(0, 0, 1, 1); }
  });

  // ── Overlay: intercepta toques cuando hay textos pendientes ──
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;z-index:10;touch-action:none;';
  overlay.style.pointerEvents = 'none';
  document.getElementById('readerApp').appendChild(overlay);
  RS.scrollOverlay = overlay;

  // ── Estado ──
  RS.idx        = _s0;
  RS.textStep   = 0;
  _updateContainerTouchAction();

  function _activateCanvas(pi) {
    RS.canvas = _canvases[pi];
    RS.ctx    = _canvases[pi]?.getContext('2d');
  }

  function _hasPendingTexts() {
    const panel = RS.panels[RS.idx];
    const texts = panel?.texts || [];
    return (panel?.text_mode || 'sequential') === 'sequential' && RS.textStep < texts.length;
  }

  function _updateOverlay() {
    const panel = RS.panels[RS.idx];
    const texts = panel?.texts || [];
    const isSeq = (panel?.text_mode || 'sequential') === 'sequential';
    const active = isSeq && texts.length > 0 && (RS.textStep < texts.length || RS.textStep > 1);
    overlay.style.pointerEvents = active ? 'all' : 'none';
  }

  // API para la carga progresiva (v41.52, ver _plOnReady): activar el canvas de una hoja y refrescar el
  // overlay de toques cuando la hoja que se estaba esperando termina de cargar.
  RS._scroll = { activate: _activateCanvas, updateOverlay: _updateOverlay };

  // ── Render inicial ──
  // v41.52: la hoja de inicio ya está lista (startReader solo se llama con ella cargada, fuentes incluidas).
  // Las demás hojas enseñan «Cargando hoja N…» (y la hoja de créditos se pinta ya) hasta que el
  // planificador de carga las va trayendo; al quedar lista, cada una se pinta sola (_plOnReady).
  // Antes se dibujaban aquí TODAS las hojas, tras esperar a las fuentes de toda la obra.
  RS.panels.forEach((panel, pi) => { if (pi !== _s0 && _full0(pi)) _plRenderSlide(pi, 0); });
  // Hoja de inicio con el primer texto visible (igual que el visor del editor)
  RS.idx      = _s0;
  RS.textStep = _initTextStep(_s0);
  _activateCanvas(_s0);
  _render();
  _updateOverlay();
  // Forzar posición inicial a la hoja de inicio (v42.17: con la hoja guardada ya no es siempre la 0). Mismo gesto que
  // _rGoToPanel: scrollTo con behavior:'instant', porque .scroll-h/.scroll-v llevan scroll-behavior:smooth en el CSS y
  // asignar scrollLeft/scrollTop animaría el recorrido desde la hoja 1 pasando por todas las intermedias (cada una se
  // procesaría como una llegada y movería la hoja actual). Su evento de scroll cae en la hoja de _prevSI (= _s0), así
  // que no se procesa como una llegada.
  {
    const _sz0 = isH ? container.clientWidth : container.clientHeight;
    container.scrollTo({ left: isH ? _s0 * _sz0 : 0, top: isH ? 0 : _s0 * _sz0, behavior: 'instant' });
  }
  _positionBtns();

  // ── Swipe en el overlay ──
  let _osx = null, _osy = null;
  // Zoom táctil (pellizco/paneo) — mismo criterio que en modo fixed (ver RZ).
  let _oArmTimer = null, _oPanning = false, _oPanned = false;
  let _oPanTx0 = 0, _oPanTy0 = 0, _oPanOrig = null;

  overlay.addEventListener('touchstart', e => {
    if (_oArmTimer) { clearTimeout(_oArmTimer); _oArmTimer = null; }
    if (e.touches.length >= 2) {
      _osx = null; _osy = null; _oPanning = false;
      _rzPinchStart(RS.canvas, e.touches);
      return;
    }
    if (e.touches.length !== 1) { _osx = null; return; }
    _osx = e.touches[0].clientX;
    _osy = e.touches[0].clientY;
    _oPanning = false; _oPanned = false;
    // Retardo habitual en táctil: si en 120ms no llega un segundo dedo, se
    // arma el paneo en vivo (solo actúa de verdad si ya hay zoom > 1).
    _oArmTimer = setTimeout(() => {
      _oArmTimer = null;
      if (RZ.scale > 1) {
        _oPanning = true;
        _oPanOrig = _rzOrigRect(RS.canvas);
        _oPanTx0 = RZ.tx; _oPanTy0 = RZ.ty;
      }
    }, RZ_TOUCH_DELAY_MS);
  }, { passive: true });

  overlay.addEventListener('touchmove', e => {
    if (e.touches.length >= 2) { _rzPinchMove(e.touches); return; }
    if (_osx === null) return;
    if (_oPanning) {
      RZ.tx = _oPanTx0 + (e.touches[0].clientX - _osx);
      RZ.ty = _oPanTy0 + (e.touches[0].clientY - _osy);
      _rzClamp(_oPanOrig);
      _rzApply(RS.canvas);
      _oPanned = true;
      return;
    }
    // Bloquear el arrastre DESDE EL PRIMER INSTANTE del gesto (no dejar que
    // el scroll nativo llegue a moverse y corregirlo después) en el sentido
    // que la hoja actual tenga prohibido — ver _panelHasNavButton (hoja con
    // botón propio: prohibido AVANZAR, solo se avanza con el botón) y
    // _panelIsJumpTarget (hoja destino de un salto: prohibido RETROCEDER).
    // Cada una bloquea solo su propio sentido; el otro queda libre desde
    // esta misma hoja.
    //
    // BUG CORREGIDO — Alberto: la versión anterior dejaba que el navegador
    // moviera el contenido y lo corregía después (vía el listener 'scroll'
    // más abajo), lo que producía un tirón/temblor visible y, peor,
    // interfería con la detección del propio toque en el botón del autor
    // de esa misma hoja — el botón dejaba de responder porque el gesto de
    // "tocar el botón" arrancaba como un ligerísimo arrastre involuntario
    // (habitual en pantallas táctiles reales) que el código de corrección
    // interrumpía a mitad de camino. Con preventDefault() aquí, el
    // navegador nunca llega a mover nada, así que no hay nada que corregir
    // ni que pueda confundir al touchend que detecta el botón.
    const _odx = e.touches[0].clientX - _osx, _ody = e.touches[0].clientY - _osy;
    if (_panelHasNavButton(RS.panels[RS.idx]) || _rAnimBlockFwd()) {   // v42.90: también con animaciones con final sin terminar
      const goingFwd = isH ? _odx < 0 : _ody < 0;
      if (goingFwd) e.preventDefault();
    }
    if (_panelIsJumpTarget(RS.idx)) {
      const goingBack = isH ? _odx > 0 : _ody > 0;
      if (goingBack) e.preventDefault();
    }
  }, { passive: false });

  overlay.addEventListener('touchend', e => {
    if (_oArmTimer) { clearTimeout(_oArmTimer); _oArmTimer = null; }
    if (_rzPinch) { _rzPinchEnd(); _osx = null; return; }
    if (_oPanning) { _oPanning = false; _osx = null; if (_oPanned) return; }
    if (_osx === null) return;
    const ex = e.changedTouches[0].clientX;
    const ey = e.changedTouches[0].clientY;
    const dx = ex - _osx, dy = ey - _osy;
    _osx = null;
    const adx = Math.abs(dx), ady = Math.abs(dy);
    // Botones de capa: prioridad absoluta sobre navegación de texto/panel
    if (!RS.isCredits) {
      const _obhit = _rBtnHitTestCanvas(ex, ey);
      if (_obhit) {
        const _oba = _obhit._buttonAction;
        if (_oba.type === 'page') { _navGoToPanelLocked(_oba.pageIdx); return; }
        // v42.81: un enlace solo con un toque; un deslizamiento que acaba encima no lo abre (sigue como navegación)
        if (_oba.type === 'url' && adx < 30 && ady < 30) { CxLink.open(_oba.url); return; }
      }
    }
    // En pantalla de créditos: tap (movimiento mínimo) → detectar enlace/botón
    if (RS.isCredits && adx < 20 && ady < 20) {
      return; // el overlay HTML gestiona los clicks en créditos
    }
    if (isH && adx < 20) return;
    if (!isH && ady < 20) return;
    if (isH && ady > adx * 1.5) return;
    if (!isH && adx > ady * 1.5) return;

    const goFwd = isH ? dx < 0 : dy < 0;
    const goBwd = isH ? dx > 0 : dy > 0;

    if (goFwd) _vsForward();
    else if (goBwd) _vsBack();
  }, { passive: true });

  // PC: Ctrl+rueda para zoom hacia el cursor (llega aquí cuando el overlay
  // está activo — con textos pendientes; ver también el listener gemelo en
  // container, para cuando el overlay tiene pointer-events:none)
  overlay.addEventListener('wheel', e => { _rzWheelZoom(e, RS.canvas); }, { passive: false });

  // ── Avanzar/Retroceder ──
  // Centralizadas aquí (en vez de repetir la misma lógica en el touchend de
  // arriba Y en el teclado, más abajo) para que el bloqueo de navegación
  // (_navLocked — ver _navDisable/_navEnable, cabecera de _rGoToPanel) se
  // compruebe en un único sitio por dirección, no en cada llamador.
  function _vsForward() {
    if (_navBlockedFwd()) return;
    if (_plCurrentLoading()) return; // la hoja actual aún se está cargando: no saltársela (v41.52)
    if (_hasPendingTexts()) {
      _startFade();
      RS.textStep++;
      _activateCanvas(RS.idx);
      _render();
      _updateOverlay();
    } else if (RS.idx < RS.panels.length - 1) {
      if (_rAnimBlockFwd()) return; // v42.90: animaciones con final sin terminar (revelar textos, arriba, sí funciona)
      if (_plGateClosed(RS.idx + 1)) { _plGateNotify(); return; } // v41.78: la siguiente aún se está cargando
      _snapTo(RS.idx + 1);
    }
  }
  function _vsBack() {
    if (_navLocked) return;
    if (RS.fadeRaf) { cancelAnimationFrame(RS.fadeRaf); RS.fadeRaf = null; RS.fadeAlpha = 0; }
    const panel = RS.panels[RS.idx];
    const isSeq = (panel?.text_mode || 'sequential') === 'sequential';
    if (isSeq && RS.textStep > 1) {
      RS.textStep--;
      _activateCanvas(RS.idx);
      _render();
      _updateOverlay();
    } else if (_panelIsJumpTarget(RS.idx)) {
      // Hoja destino de un salto: prohibido retroceder desde aquí (ver
      // _panelIsJumpTarget) — revelar texto hacia atrás en ESTA misma hoja
      // (arriba) sigue funcionando con normalidad, esto solo afecta al
      // cambio de hoja.
      return;
    } else if (RS.idx > 0) {
      if (_plGateClosed(RS.idx - 1)) { _plGateNotify(); return; } // v41.78: la anterior aún se está cargando
      _snapTo(RS.idx - 1);
    }
  }

  // ── Scroll nativo: detectar llegada a nuevo panel ──
  let _prevSI = _s0, _scrollRaf = null, _gateSettleT = 0;
  // v41.78 — red de seguridad del bloqueo de paso: si un gesto que el bloqueo no ve venir (barra de desplazamiento, PgDn nativo…) deja la
  // vista a medio camino hacia una hoja que se está cargando, 350 ms después de que pare el scroll se devuelve a la hoja actual.
  function _gateSettle() {
    _gateSettleT = 0;
    if (!_plGateOn() || _navLocked || _PL.ptrDown > 0) return;
    // Un salto deliberado (_rGoToPanel) acaba de mover el scroll y su llegada aún no se ha procesado (el evento de scroll llega en el
    // fotograma siguiente): no deshacerlo. Sin esto, un salto pedido justo cuando vence el temporizador se anulaba solo.
    if (RS._arrFresh && (performance.now() - RS._arrFresh.t) < _FRESH_ARRIVAL_MS) return;
    const size = isH ? container.clientWidth : container.clientHeight;
    if (!size) return;
    if (!(_plGateClosed(RS.idx + 1) || _plGateClosed(RS.idx - 1))) return;
    const pos = isH ? container.scrollLeft : container.scrollTop, want = RS.idx * size;
    if (Math.abs(pos - want) > 2) container.scrollTo({ left: isH ? want : 0, top: isH ? 0 : want, behavior: 'instant' });
  }
  container.addEventListener('scroll', () => {
    if (_plGateOn()) { clearTimeout(_gateSettleT); _gateSettleT = setTimeout(_gateSettle, 350); }
    if (_scrollRaf) cancelAnimationFrame(_scrollRaf);
    _scrollRaf = requestAnimationFrame(() => {
      const pos  = isH ? container.scrollLeft : container.scrollTop;
      const size = isH ? container.clientWidth : container.clientHeight;
      if (!size) return;
      const si = Math.max(0, Math.min(RS.panels.length - 1, Math.round(pos / size)));
      if (si === _prevSI) return;

      // _navLocked (ver _navDisable/_navEnable, cabecera de _rGoToPanel) lo
      // pone a true _navGoToPanelLocked() justo antes de lanzar el propio
      // scrollTo() del botón de autor — es la señal de "este cambio de
      // posición lo ha causado un salto deliberado, no un arrastre real del
      // usuario". Sin comprobarla aquí, la protección de abajo interceptaría
      // TAMBIÉN los saltos del propio botón que la originan.
      if (!_navLocked) {
        const _goingFwdNow  = si > _prevSI;
        const _goingBackNow = si < _prevSI;
        // Hoja con botón propio (prohibido AVANZAR desde ella — retroceder
        // SÍ está permitido): si nos alejamos de ella hacia adelante sin
        // usar el botón, corregir. El arrastre nativo del dedo no pasa por
        // advance()/_vsForward(), que gestionan solo teclado y toque/clic
        // discretos, así que se colaba igual sin esto.
        // BUG CORREGIDO — Alberto: "permite el desplazamiento de hoja con
        // gestos" en una hoja con botón propio.
        // v42.90: lo mismo si la hoja que se abandona tiene animaciones con final sin terminar (_rAnimBlockFwd).
        if (_goingFwdNow && (_panelHasNavButton(RS.panels[_prevSI]) || _rAnimBlockFwd(_prevSI))) {
          container.scrollTo({ left: isH ? _prevSI * size : 0, top: isH ? 0 : _prevSI * size, behavior: 'instant' });
          return;
        }
        // v41.78 — bloqueo de paso: no se llega a una hoja que aún se está cargando (rueda, teclado de desplazamiento, barra de
        // scroll o un fling que se salte hojas; el arrastre táctil ya lo impide touch-action, ver _updateContainerTouchAction).
        // El aterrizaje se recorta en la última hoja alcanzable. Un SALTO deliberado (barra de hojas, botón «ir a hoja», «Volver a leer»;
        // _rGoToPanel lo marca con _markFreshArrival) no se recorta: llega a su destino como siempre, con su marcador y la barra de carga.
        const _deliberate = !!(RS._arrFresh && RS._arrFresh.idx === si && (performance.now() - RS._arrFresh.t) < _FRESH_ARRIVAL_MS);
        if (_plGateOn() && !_deliberate) {
          let _stopAt = null;
          if (_goingFwdNow) { for (let i = _prevSI + 1; i <= si; i++) { if (_plGateClosed(i)) { _stopAt = i - 1; break; } } }
          else if (_goingBackNow) { for (let i = _prevSI - 1; i >= si; i--) { if (_plGateClosed(i)) { _stopAt = i + 1; break; } } }
          if (_stopAt !== null) {
            container.scrollTo({ left: isH ? _stopAt * size : 0, top: isH ? 0 : _stopAt * size, behavior: 'instant' });
            _plGateNotify();
            return;
          }
        }
        // Hoja destino de un salto (prohibido RETROCEDER desde ella —
        // avanzar SÍ está permitido): recorre desde la posición actual
        // hacia atrás buscando la hoja marcada más alta que se cruzaría —
        // cubre tanto un paso sencillo (7→6) como un arrastre largo que
        // salte varias hojas de golpe (10→2 cruzando la 7) — y recorta el
        // aterrizaje justo en esa hoja en vez de dejarlo pasar de largo.
        if (_goingBackNow) {
          let _jumpBoundary = null;
          for (let i = _prevSI; i > si; i--) {
            if (_panelIsJumpTarget(i)) { _jumpBoundary = i; break; }
          }
          if (_jumpBoundary !== null) {
            container.scrollTo({ left: isH ? _jumpBoundary * size : 0, top: isH ? 0 : _jumpBoundary * size, behavior: 'instant' });
            return;
          }
        }
      }
      // v41.53/41.54: un salto DELIBERADO (botón «ir a hoja», barra de hojas, «Volver a leer» de los créditos)
      // no es un retroceso aunque el destino quede detrás: la hoja llega con el primer texto (secuencial), igual
      // que en modo fixed — ver _rGoToPanel (_markFreshArrival). El retroceso natural (swipe/flecha) sigue
      // dejando todos los textos revelados.
      const _freshArrival = _consumeFreshArrival(si);
      const goingBack = si < _prevSI && !_freshArrival;
      // Zoom del contenido: nunca debe sobrevivir a un cambio de hoja — se
      // resetea la hoja que se abandona, así que si se vuelve a visitar más
      // tarde aparece de nuevo a tamaño normal (pedido explícito de Alberto).
      _rzReset(_canvases[_prevSI]);
      _rParkPanel(_prevSI, RS.textStep);   // v43.27: la hoja que se deja vuelve a su estado inicial y se repinta así (al asomar de nuevo no enseña el final de su visita anterior)
      _prevSI = si;
      RS.idx  = si;
      _activateCanvas(si);
      _updateContainerTouchAction();
      _rParkPanel(si); _rAnimGateArm(si);   // v43.27: la nueva queda aparcada (y con el bloqueo de avance ya puesto si tiene animaciones con final)…
      _rArmPanel(si);       // …y se arma —una sola hora para todos sus temporizadores— cuando está lista y el deslizamiento ha quedado quieto
      const np    = RS.panels[si];
      const ntxts = np?.texts || [];
      const isSeq = (np?.text_mode || 'sequential') === 'sequential';
      if (!isSeq || ntxts.length === 0) {
        RS.textStep = 0;
      } else if (goingBack) {
        RS.textStep = ntxts.length;
      } else {
        RS.textStep = 1;
      }
      _render();
      _updateOverlay();
      // v41.52: si la hoja aún no está cargada se enseña «Cargando hoja N…» (en _render) y se carga YA;
      // al terminar, _plOnReady completa la llegada (textos según el sentido, animaciones, dibujado).
      _plOnArrive(si, goingBack ? 'back' : 'fwd');
      // Si es la hoja de créditos en modo scroll, esperar a que el scroll
      // se detenga completamente antes de montar los botones interactivos
      if (RS.panels[si]?.isCredits) {
        _mountCreditsWhenScrollEnds(container, isH);
      }
    });
  }, { passive: true });

  // ── Botones de capa — container táctil (cuando overlay está inactivo) ──
  // El overlay tiene pointer-events:none cuando no hay textos pendientes;
  // en ese caso los toques llegan al container de scroll. Es también la vía
  // principal por la que llega el pellizco de zoom, ya que la mayor parte
  // de la lectura transcurre con el overlay inactivo.
  let _csx = null, _csy = null;
  let _cArmTimer = null, _cPanning = false, _cPanned = false;
  let _cPanTx0 = 0, _cPanTy0 = 0, _cPanOrig = null;

  container.addEventListener('touchstart', e => {
    if (_cArmTimer) { clearTimeout(_cArmTimer); _cArmTimer = null; }
    if (e.touches.length >= 2) {
      _csx = null; _cPanning = false;
      _rzPinchStart(RS.canvas, e.touches);
      return;
    }
    if (e.touches.length !== 1) { _csx = null; return; }
    _csx = e.touches[0].clientX;
    _csy = e.touches[0].clientY;
    _cPanning = false; _cPanned = false;
    // Retardo habitual en táctil: si en 120ms no llega un segundo dedo, se
    // arma el paneo en vivo (solo actúa de verdad si ya hay zoom > 1) — con
    // zoom en 1x el arrastre sigue siendo el scroll nativo de siempre.
    _cArmTimer = setTimeout(() => {
      _cArmTimer = null;
      if (RZ.scale > 1) {
        _cPanning = true;
        _cPanOrig = _rzOrigRect(RS.canvas);
        _cPanTx0 = RZ.tx; _cPanTy0 = RZ.ty;
      }
    }, RZ_TOUCH_DELAY_MS);
  }, { passive: true });

  container.addEventListener('touchmove', e => {
    if (e.touches.length >= 2) { _rzPinchMove(e.touches); e.preventDefault(); return; }
    if (_csx === null) return;
    if (_cPanning) {
      // Tomar el control sobre el scroll nativo mientras se panea con zoom activo
      RZ.tx = _cPanTx0 + (e.touches[0].clientX - _csx);
      RZ.ty = _cPanTy0 + (e.touches[0].clientY - _csy);
      _rzClamp(_cPanOrig);
      _rzApply(RS.canvas);
      _cPanned = true;
      e.preventDefault();
      return;
    }
    // Bloquear el arrastre DESDE EL PRIMER INSTANTE del gesto (no dejar que
    // el scroll nativo llegue a moverse y corregirlo después) — mismo
    // criterio y mismo bug corregido que en el touchmove gemelo de overlay,
    // ver su comentario para el detalle completo.
    const _cdx = e.touches[0].clientX - _csx, _cdy = e.touches[0].clientY - _csy;
    if (_panelHasNavButton(RS.panels[RS.idx]) || _rAnimBlockFwd()) {   // v42.90: también con animaciones con final sin terminar
      const goingFwd = isH ? _cdx < 0 : _cdy < 0;
      if (goingFwd) e.preventDefault();
    }
    if (_panelIsJumpTarget(RS.idx)) {
      const goingBack = isH ? _cdx > 0 : _cdy > 0;
      if (goingBack) e.preventDefault();
    }
    // v41.78: tampoco se arrastra hacia una hoja contigua que aún se está cargando (touch-action ya lo impide al empezar el gesto;
    // esto cubre el caso de que la hoja pasara a «cargándose» con el dedo ya apoyado) y se avisa con la barra.
    if (_plGateOn() && (Math.abs(isH ? _cdx : _cdy) > 12)) {
      const gFwd = isH ? _cdx < 0 : _cdy < 0;
      if (_plGateClosed(RS.idx + (gFwd ? 1 : -1))) { e.preventDefault(); _plGateNotify(); }
    }
  }, { passive: false });

  container.addEventListener('touchend', e => {
    if (_cArmTimer) { clearTimeout(_cArmTimer); _cArmTimer = null; }
    if (_rzPinch) { _rzPinchEnd(); _csx = null; return; }
    if (_cPanning) { _cPanning = false; _csx = null; if (_cPanned) return; }
    if (_csx === null) return;
    const _cex = e.changedTouches[0].clientX;
    const _cey = e.changedTouches[0].clientY;
    const _cadx = Math.abs(_cex - _csx), _cady = Math.abs(_cey - _csy);
    _csx = null;
    // Botones de capa: prioridad absoluta — comprobarlo ANTES de la
    // distancia de movimiento, igual que ya hacen el touchend gemelo de
    // overlay (más arriba) y el de modo fijo (más abajo).
    //
    // BUG CORREGIDO — Alberto: "el botón no navega". Aquí la comprobación
    // de distancia (línea de abajo, "solo taps < 30px") se hacía ANTES del
    // hit-test del botón, así que si el dedo se movía 30px o más durante el
    // propio toque — más probable ahora que el arrastre nativo ya no
    // "absorbe" ese movimiento visualmente (ver el touchmove de arriba,
    // que impide el scroll con preventDefault en una hoja con botón) — el
    // código salía antes de comprobar siquiera si se había tocado el botón.
    const _cbhit = _rBtnHitTestCanvas(_cex, _cey);
    if (_cbhit) {
      const _cba = _cbhit._buttonAction;
      if (_cba.type === 'page') { _navGoToPanelLocked(_cba.pageIdx); return; }
      if (_cba.type === 'url' && _cadx < 30 && _cady < 30) { CxLink.open(_cba.url); return; } // v42.81: enlace solo con toque
    }
    // Solo taps (< 30 px): los swipes los maneja el scroll nativo
    if (isH ? _cadx >= 30 : _cady >= 30) return;
  }, { passive: true });

  // PC: Ctrl+rueda para zoom hacia el cursor (llega aquí cuando el overlay
  // está inactivo — sin textos pendientes; ver también el listener gemelo
  // en overlay, para cuando sí hay textos pendientes)
  container.addEventListener('wheel', e => {
    _rzWheelZoom(e, RS.canvas);
    // v41.78 — la rueda hacia una hoja contigua que aún se está cargando se cancela ANTES de que el navegador empiece a desplazar
    // (corregir el scroll después peleaba con la animación de la rueda y el ajuste a las hojas: la vista se quedaba a medio camino).
    // v42.90 — lo mismo con la rueda hacia delante mientras la hoja tiene animaciones con final sin terminar.
    if (e.ctrlKey || e.defaultPrevented) return;
    const d = isH ? (e.deltaX || (e.shiftKey ? e.deltaY : 0)) : e.deltaY;
    if (d > 0 && _rAnimBlockFwd()) { e.preventDefault(); return; }
    if (!_plGateOn()) return;
    if (d && _plGateClosed(RS.idx + (d > 0 ? 1 : -1))) { e.preventDefault(); _plGateNotify(); }
  }, { passive: false });

  // ── Botones de capa — ratón / PC (container) + arrastre para panear con zoom ──
  let _smpdX = null, _smpdY = null, _smpPanning = false, _smpPanTx0 = 0, _smpPanTy0 = 0, _smpPanOrig = null;
  container.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse') return;
    _smpdX = e.clientX; _smpdY = e.clientY;
    _smpPanning = RZ.scale > 1;
    if (_smpPanning) {
      _smpPanOrig = _rzOrigRect(RS.canvas);
      _smpPanTx0 = RZ.tx; _smpPanTy0 = RZ.ty;
    }
  }, { passive: true });
  container.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || _smpdX === null || !_smpPanning) return;
    RZ.tx = _smpPanTx0 + (e.clientX - _smpdX);
    RZ.ty = _smpPanTy0 + (e.clientY - _smpdY);
    _rzClamp(_smpPanOrig);
    _rzApply(RS.canvas);
  }, { passive: true });
  container.addEventListener('pointerup', e => {
    if (e.pointerType !== 'mouse' || _smpdX === null) return;
    const _sdx = Math.abs(e.clientX - _smpdX), _sdy = Math.abs(e.clientY - _smpdY);
    const _wasPanning = _smpPanning;
    _smpdX = null; _smpdY = null; _smpPanning = false;
    if (_wasPanning) return; // fue paneo, no un clic
    // Botones de capa: prioridad absoluta — mismo criterio que touchend,
    // ver su comentario para el detalle del bug corregido.
    const _sbhit = _rBtnHitTestCanvas(e.clientX, e.clientY);
    if (_sbhit) {
      const _sba = _sbhit._buttonAction;
      if (_sba.type === 'page') { _navGoToPanelLocked(_sba.pageIdx); return; }
      if (_sba.type === 'url' && _sdx <= 15 && _sdy <= 15) { CxLink.open(_sba.url); return; } // v42.81: enlace solo con clic
    }
    if (_sdx > 15 || _sdy > 15) return; // fue arrastre, no clic
  }, { passive: true });

  // ── Teclado PC ──
  RS.keyHandler = e => {
    const fwd = ['ArrowRight','ArrowDown','Space','Enter'].includes(e.code);
    const bwd = ['ArrowLeft','ArrowUp'].includes(e.code);
    if (fwd) { e.preventDefault(); _vsForward(); }
    if (bwd) { e.preventDefault(); _vsBack(); }
    if (e.key === 'Escape') {
      if (RS.isEmbed) { try { window.parent.postMessage({ type: 'reader:close' }, '*'); } catch(_) {} }
    }
  };
  document.addEventListener('keydown', RS.keyHandler);

  // ── Resize / giro de dispositivo ──
  RS.resizeFn = () => {
    const _vw = window.innerWidth, _vh = window.innerHeight;
    // Reajustar dimensiones de cada slide y canvas
    Array.from(container.children).forEach((slide, pi) => {
      const panel = RS.panels[pi]; if (!panel) return;
      const { pw, ph } = _panelDims(pi);
      const scale = _capScaleTabletPC(Math.min(_vw / pw, _vh / ph), _vw, _vh);
      slide.style.width  = _vw + 'px';
      slide.style.height = _vh + 'px';
      const cv = slide.querySelector('canvas');
      if (cv) {
        cv.style.width  = Math.round(pw * scale) + 'px';
        cv.style.height = Math.round(ph * scale) + 'px';
        // Zoom del contenido: las dimensiones base cambian con el resize —
        // resetear también aquí para no arrastrar un transform calculado
        // sobre medidas que ya no son válidas.
        _rzReset(cv);
      }
    });
    // Reposicionar al panel activo
    const _sz = isH ? container.clientWidth : container.clientHeight;
    if (_sz) container.scrollTo({ left: isH ? RS.idx*_sz : 0, top: isH ? 0 : RS.idx*_sz, behavior:'instant' });
    // Redibujar panel activo
    _activateCanvas(RS.idx);
    _render();
    // Reposicionar botones
    _positionBtns();
  };
  setTimeout(() => {
    window.addEventListener('resize', RS.resizeFn);
    window.addEventListener('orientationchange', () => {
      setTimeout(RS.resizeFn, 100);
      setTimeout(RS.resizeFn, 400);
    });
    const _onFsChange = () => setTimeout(RS.resizeFn, 50);
    document.addEventListener('fullscreenchange',       _onFsChange);
    document.addEventListener('webkitfullscreenchange', _onFsChange);
  }, 300);

  // ── scrollTo programático ──
  function _snapTo(idx) {
    const size = isH ? container.clientWidth : container.clientHeight;
    container.scrollTo({
      left:     isH ? idx * size : 0,
      top:      isH ? 0 : idx * size,
      behavior: 'smooth',
    });
  }

  const isTouch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  _readerToast(
    isH ? (isTouch ? I18n.t('reader_navSwipeH') : I18n.t('reader_navKeysH'))
        : (isTouch ? I18n.t('reader_navSwipeV') : I18n.t('reader_navKeysV')),
    4000
  );
}


// ── POSICIÓN DE BOTONES ───────────────────────────────────────

function _positionBtns() {
  const PAD = 8, OFY = 10;
  let cl, ct, cw, ch;

  const scrollContainer = document.getElementById('scrollReader');
  const isScrollMode = scrollContainer && scrollContainer.className.includes('scroll-');

  if (isScrollMode) {
    // Modo scroll: calcular posición del canvas desde dimensiones del panel activo
    const { pw, ph } = _panelDims(RS.idx);
    const vw = window.innerWidth, vh = window.innerHeight;
    const scale = _capScaleTabletPC(Math.min(vw / pw, vh / ph), vw, vh);
    const dw = Math.round(pw * scale), dh = Math.round(ph * scale);
    cl = Math.round((vw - dw) / 2);
    ct = Math.round((vh - dh) / 2);
    cw = dw;
    ch = dh;
  } else {
    // Modo fixed: el canvas tiene position:absolute con left/top explícitos
    const c = RS.canvas;
    if (!c) return;
    cl = parseInt(c.style.left)   || 0;
    ct = parseInt(c.style.top)    || 0;
    cw = parseInt(c.style.width)  || 0;
    ch = parseInt(c.style.height) || 0;
  }

  const fsBtn      = document.getElementById('fullscreenToggle');
  const closeBtn    = document.getElementById('closeBtn');
  const pageNavBtn  = document.getElementById('pageNavToggle');
  const offlineBtn  = document.getElementById('offlineDlBtn');

  if (fsBtn) {
    fsBtn.style.left = (cl + PAD) + 'px';
    fsBtn.style.top  = (ct + OFY) + 'px';
  }
  if (closeBtn) {
    const btnW = closeBtn.getBoundingClientRect().width || 32;
    closeBtn.style.left = (cl + cw - PAD - btnW) + 'px';
    closeBtn.style.top  = (ct + OFY) + 'px';
  }
  if (pageNavBtn) {
    // Simétrico a fsBtn (esquina superior izquierda) pero pegado abajo
    const btnH = pageNavBtn.getBoundingClientRect().height || 24;
    pageNavBtn.style.left = (cl + PAD) + 'px';
    pageNavBtn.style.top  = (ct + ch - OFY - btnH) + 'px';
  }
  if (offlineBtn) {
    // Simétrico a closeBtn (esquina superior derecha) pero pegado abajo
    const btnW = offlineBtn.getBoundingClientRect().width  || 32;
    const btnH = offlineBtn.getBoundingClientRect().height || 24;
    offlineBtn.style.left = (cl + cw - PAD - btnW) + 'px';
    offlineBtn.style.top  = (ct + ch - OFY - btnH) + 'px';
  }
}

// ── BARRA DE NAVEGACIÓN POR HOJA ──────────────────────────────
// Botón inferior izquierdo: muestra "hoja actual/total" y abre una barra
// inferior con un slider para saltar directamente a cualquier hoja
// arrastrando — mismo patrón que lectores de ebooks/PDF habituales (Kindle,
// Apple Books, Google Play Books). El salto real reutiliza _rGoToPanel, ya
// corregido para funcionar igual en los tres modos de navegación
// (fixed/horizontal/vertical) — ver su comentario de cabecera.
let _pageNavOpen      = false;
let _pageNavDragging  = false;
// Ver _readerGifTick más arriba: al redibujar en segundo plano una hoja CON
// ANIMACIÓN que no es la visible (para mantenerla al día aunque no se esté
// mirando), ese código cambia RS.idx TEMPORALMENTE a esa otra hoja mientras
// llama a _render() y lo restaura justo después. Sin esta bandera,
// _pageNavUpdate() (llamada desde dentro de _render()) leía RS.idx justo en
// ese instante y mostraba el número de ESA hoja de fondo en vez de la que de
// verdad se está viendo — de ahí que el contador/slider "saltara" a la hoja
// con la animación de forma intermitente (justo cuando le tocaba redibujar
// un fotograma). BUG CORREGIDO — Alberto, verificado leyendo el código de
// _readerGifTick, no es un problema de scroll ni de flujo de texto.
let _pageNavSuppressUpdate = false;
// Temporizador del cierre automático de la barra tras soltar el dedo.
let _pageNavAutoCloseTimer = null;

// Mantiene el botón (y la barra, si está abierta) al día con la hoja real.
// Se llama desde _render(), así que cubre CUALQUIER vía de navegación
// (swipe, teclado, botones "ir a hoja" dentro de la obra, o esta misma
// barra) sin tener que enganchar el contador en cada sitio por separado.
function _pageNavUpdate() {
  if (_pageNavSuppressUpdate) return;
  const total    = RS.panels.length;
  const current  = RS.idx + 1;
  const toggleBtn = document.getElementById('pageNavToggle');
  // Hoja de recorrido dirigido (Alberto: botón de autor "ir a hoja...") — la
  // barra tampoco debe poder usarse como atajo para saltarse esa restricción.
  // v42.91 (Alberto): las animaciones con final sin terminar (_rAnimBlockFwd, v42.90) NO restringen la barra: es un salto deliberado,
  // como los botones del autor; el cierre solo afecta al avance normal de lectura (toque, teclas, deslizar, rueda).
  const restricted = _panelHasNavButton(RS.panels[RS.idx]);
  if (toggleBtn) {
    toggleBtn.textContent = current + '/' + total;
    toggleBtn.disabled = restricted;
    toggleBtn.classList.toggle('page-nav-restricted', restricted);
  }
  if (restricted && _pageNavOpen) _pageNavCloseBar();
  if (_pageNavOpen && !_pageNavDragging) {
    const slider = document.getElementById('pageNavSlider');
    const label  = document.getElementById('pageNavLabel');
    if (slider) slider.value = current;
    if (label)  label.textContent = I18n.t('reader_pageOf', { current, total });
  }
}

function _pageNavOpenBar() {
  // Defensa adicional: aunque el botón esté deshabilitado (lo normal), no
  // abrir si por lo que sea se llega a llamar igualmente en una hoja
  // restringida.
  if (_panelHasNavButton(RS.panels[RS.idx])) return;   // v42.91: _rAnimBlockFwd no cuenta aquí (ver _pageNavUpdate)
  const bar    = document.getElementById('pageNavBar');
  const scrim  = document.getElementById('pageNavScrim');
  const slider = document.getElementById('pageNavSlider');
  const label  = document.getElementById('pageNavLabel');
  if (!bar || !slider) return;
  clearTimeout(_pageNavAutoCloseTimer);
  const total = RS.panels.length;
  slider.max   = total;
  slider.value = RS.idx + 1;
  if (label) label.textContent = I18n.t('reader_pageOf', { current: RS.idx + 1, total });
  bar.classList.remove('hidden');
  if (scrim) scrim.classList.remove('hidden');
  _pageNavOpen = true;
  // Mientras la barra está abierta (dedo/cursor sobre ella) la navegación
  // normal (swipe/tap/teclado) queda desactivada — ver _navDisable, cabecera
  // de _rGoToPanel. Se reactiva en _pageNavCloseBar.
  _navDisable();
}

function _pageNavCloseBar() {
  clearTimeout(_pageNavAutoCloseTimer);
  const bar   = document.getElementById('pageNavBar');
  const scrim = document.getElementById('pageNavScrim');
  if (bar)   bar.classList.add('hidden');
  if (scrim) scrim.classList.add('hidden');
  _pageNavOpen = false;
  _navEnable();
}

// Se llama una sola vez, desde startReader() — RS.panels ya está completo
// en ese punto (incluida la hoja de créditos añadida al final).
function _setupPageNavBar() {
  const toggleBtn = document.getElementById('pageNavToggle');
  const bar       = document.getElementById('pageNavBar');
  const scrim     = document.getElementById('pageNavScrim');
  const slider    = document.getElementById('pageNavSlider');
  const label     = document.getElementById('pageNavLabel');
  if (!toggleBtn || !bar || !slider) return;

  slider.max = RS.panels.length;
  _pageNavUpdate();

  toggleBtn.addEventListener('click', () => {
    if (_pageNavOpen) _pageNavCloseBar(); else _pageNavOpenBar();
  });
  toggleBtn.addEventListener('touchend', e => { e.stopPropagation(); }, { passive: false });

  // Cerrar al tocar fuera: el scrim absorbe el toque para que no llegue al
  // canvas/scroll de debajo y dispare, encima, un cambio de hoja por swipe.
  if (scrim) scrim.addEventListener('pointerdown', _pageNavCloseBar);

  // Arrastre: solo previsualiza la etiqueta (barato). Navegar en cada pixel
  // de arrastre sería costoso — sobre todo en modo scroll, donde cada salto
  // dispara un scrollTo — y daría sensación de tirón. El salto real ocurre
  // al soltar (evento 'change').
  slider.addEventListener('input', () => {
    _pageNavDragging = true;
    // El usuario sigue interactuando — cancelar cualquier cierre automático pendiente
    clearTimeout(_pageNavAutoCloseTimer);
    if (label) label.textContent = I18n.t('reader_pageOf', { current: slider.value, total: slider.max });
  });
  slider.addEventListener('change', () => {
    _pageNavDragging = false;
    _navGoToPanelLocked(parseInt(slider.value, 10) - 1);
    // Alberto: cerrar la barra sola 1s después de levantar el dedo
    clearTimeout(_pageNavAutoCloseTimer);
    _pageNavAutoCloseTimer = setTimeout(_pageNavCloseBar, 1000);
  });
  // Mientras el foco está en el slider, que las flechas lo muevan a él (su
  // comportamiento nativo) y no, ADEMÁS, disparen advance()/goBack() vía el
  // keydown global de _setupControls.
  slider.addEventListener('keydown', e => e.stopPropagation());
}

// ── EXPORTAR COMO ARCHIVO STANDALONE (distribución fuera de la app) ──
// Alberto: "un autor puede querer distribuir su obra fuera de la app". A
// diferencia de la copia en IndexedDB (solo sirve en este mismo dispositivo,
// para releer el mismo enlace más tarde), esto genera un único archivo
// .html que lleva DENTRO el lector completo + la obra + las fuentes que usa
// — se puede compartir por cualquier medio (email, USB, mensajería) y
// abrirse en cualquier dispositivo con navegador, sin conexión, sin haber
// visitado nunca comxow.com. La hoja de créditos (con el enlace a
// comxow.com en pestaña nueva, ver _mountCreditsButtons) es la única vía de
// vuelta a la app desde un archivo así — por eso _startFromOfflineSnapshot
// la añade siempre, pase lo que pase.

async function _fetchText(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error('No se pudo descargar ' + url);
  return r.text();
}
async function _fetchDataUrl(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error('No se pudo descargar ' + url);
  const blob = await r.blob();
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload  = e => res(e.target.result);
    fr.onerror = () => rej(new Error('No se pudo leer ' + url));
    fr.readAsDataURL(blob);
  });
}

// typefaces.css tal cual, con cada url('XXX.woff2') sustituida por su data: URI
// — se incrustan TODAS las fuentes disponibles (no solo las que usa esta
// obra en concreto) para no depender de enumerar correctamente cada posible
// campo de fuente (incluidos overrides por tramo de texto enriquecido);
// ~900KB de más en el archivo final es un margen razonable a cambio de no
// arriesgarse a que una burbuja se vea con una fuente equivocada.
async function _buildFontsCssInline() {
  const fontsUrl = new URL('../fonts/typefaces.css', location.href).href;
  let css = await _fetchText(fontsUrl);
  const names = [...new Set([...css.matchAll(/url\('([^']+\.woff2)'\)/g)].map(m => m[1]))];
  const resolved = {};
  for (const fname of names) {
    const fontUrl = new URL('../fonts/' + fname, location.href).href;
    resolved[fname] = await _fetchDataUrl(fontUrl);
  }
  return css.replace(/url\('([^']+\.woff2)'\)/g, (full, fname) => "url('" + (resolved[fname] || full) + "')");
}

// Nombre de archivo seguro a partir del título de la obra
function _safeFileName(title) {
  const base = (title || I18n.t('reader_defaultWorkTitle').toLowerCase()).trim()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // quitar acentos
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 80);
  return (base || 'work') + '.html';
}

// Construye el documento HTML autocontenido completo. Usa una plantilla
// estática (no el DOM en vivo de la sesión de lectura actual) a propósito:
// el DOM en vivo puede tener posiciones/estados calculados para ESTA
// ventana concreta (tamaño de pantalla, hoja actual, barra abierta, botón
// ya en estado "descargada"...) que no deben quedar grabados en el archivo
// — el archivo exportado debe arrancar siempre limpio, sea quien sea que lo
// abra y en el dispositivo que sea.
// v42.27: `pre` = la instantánea que el llamador ya construyó (el botón de descarga guarda la copia del dispositivo Y baja este
// archivo con UNA sola instantánea; antes se construía dos veces y cada vez se volvían a pedir las hojas que no estaban en memoria).
// v42.82: algunos visores abren el archivo sin permiso para guardar datos (marco aislado) y el primer acceso a
// localStorage detenía la lectura. Dentro del archivo, y solo en ese caso, se usa memoria mientras se lee.
const _RD_STORAGE_SHIM = `['localStorage', 'sessionStorage'].forEach(function (n) {
  try { void window[n].length; } catch (_) {
    var m = Object.create(null);
    Object.defineProperty(window, n, { configurable: true, value: {
      getItem: function (k) { return k in m ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); },
      removeItem: function (k) { delete m[k]; },
      clear: function () { m = Object.create(null); },
      key: function (i) { return Object.keys(m)[i] || null; },
      get length() { return Object.keys(m).length; }
    } });
  }
});`;

async function _buildStandaloneBundle(pre) {
  if (!RS._sourcePanels) return null;
  const snapshot = pre || await _buildOfflineSnapshot();
  if (!snapshot) return null;

  // IMPORTANTE: cada dependencia se incrusta DENTRO de una etiqueta
  // <script>/<style> del propio documento generado — cualquier '</script'
  // o '</style' que aparezca LITERALMENTE dentro de ese texto (p.ej.
  // reader.js contiene, en su propio código fuente, la cadena '</script>'
  // — la propia línea que construye las etiquetas de las demás
  // dependencias, más abajo) cerraría esa etiqueta de golpe para el
  // analizador HTML, dejando el resto del script como marcado suelto. La
  // barra escapada (\/) no cambia el JS/CSS resultante en tiempo de
  // ejecución, solo rompe la coincidencia literal para el parser HTML.
  const _escClose = (s, tag) => s.replace(new RegExp('</' + tag, 'gi'), '<\\/' + tag);

  const scriptSrcs = Array.from(document.querySelectorAll('script[src]')).map(el => el.src);
  const scripts = [];
  for (const src of scriptSrcs) scripts.push(_escClose(await _fetchText(src), 'script'));

  const readerCss  = _escClose(await _fetchText(new URL('reader.css', location.href).href), 'style');
  const fontsCss   = _escClose(await _buildFontsCssInline(), 'style');
  const logoData   = await _fetchDataUrl(new URL('../logo.svg', location.href).href);
  const loadingImg = await _fetchDataUrl(new URL('../loading-icon.png', location.href).href);

  const title = (snapshot.title || I18n.t('reader_defaultWorkTitle')) + ' — ComXow';
  const snapshotJson = JSON.stringify(snapshot).replace(/</g, '\\u003c'); // evitar cierre prematuro de </script>

  const html = `<!DOCTYPE html>
<html lang="${I18n.getLang()}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no, viewport-fit=cover">
<title>${title.replace(/</g, '&lt;')}</title>
<meta name="theme-color" content="#111111">
<style>${fontsCss}</style>
<style>${readerCss}</style>
</head>
<body>
<noscript><div class="rd-noscript">${I18n.t('reader_noScript')}</div></noscript>

<div id="loadingScreen" class="loading-screen">
  <div class="loading-logo">
    <img src="${loadingImg}" data-i18n-alt="loadingAlt" alt="Cargando" style="height:40px;width:auto;">
    <img src="${logoData}" alt="Comxow" style="height:40px;width:auto;">
  </div>
  <div id="loadingMsg" class="loading-msg" data-i18n="reader_loadingWork">${I18n.t('reader_loadingWork')}</div>
  <div class="loading-progress-wrap">
    <div class="loading-progress-bar" id="loadingBar"></div>
  </div>
  <div class="loading-progress-label" id="loadingLabel"></div>
</div>

<div id="errorScreen" class="error-screen hidden">
  <div class="error-card">
    <div class="error-icon">\u{1F4ED}</div>
    <h2 data-i18n="reader_workNotAvailableTitle">${I18n.t('reader_workNotAvailableTitle')}</h2>
    <p id="errorMsg" data-i18n="reader_errorWorkNotFound">${I18n.t('reader_errorWorkNotFound')}</p>
    <a href="javascript:history.back()" class="btn-yellow" data-i18n="intro_back">${I18n.t('intro_back')}</a>
  </div>
</div>

<div id="readerApp" class="reader-app hidden">
  <canvas id="readerCanvas"></canvas>
  <div id="scrollReader"></div>
  <button id="fullscreenToggle" class="corner-btn corner-tl" data-i18n-aria="reader_fullscreenLabel" aria-label="${I18n.t('reader_fullscreenLabel')}">[ ]</button>
  <button id="closeBtn" class="corner-btn corner-tr" data-i18n-aria="reader_closeLabel" aria-label="${I18n.t('reader_closeLabel')}">&#x2715;</button>
  <button id="pageNavToggle" class="corner-btn corner-bl" data-i18n-aria="reader_goToPageLabel" aria-label="${I18n.t('reader_goToPageLabel')}">1/1</button>
  <button id="offlineDlBtn" class="corner-btn corner-br hidden" data-i18n-aria="reader_downloadOfflineTitle" aria-label="${I18n.t('reader_downloadOfflineTitle')}">&#x2B07;</button>
  <div id="pageNavScrim" class="page-nav-scrim hidden"></div>
  <div id="pageNavBar" class="page-nav-bar hidden">
    <div class="page-nav-bar-label" id="pageNavLabel">${I18n.t('reader_pageOf', { current: 1, total: 1 })}</div>
    <input type="range" id="pageNavSlider" class="page-nav-slider" min="1" max="1" value="1" step="1" data-i18n-aria="reader_selectPageLabel" aria-label="${I18n.t('reader_selectPageLabel')}">
  </div>
  <div id="readerToast" class="reader-toast"></div>
  <div id="readerLoadBar" class="rd-loadbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-hidden="true">
    <div class="rd-loadbar-label" id="readerLoadLabel"></div>
    <div class="rd-loadbar-track"><div class="rd-loadbar-fill" id="readerLoadFill"></div></div>
  </div>
</div>

<script>window.__EMBEDDED_WORK__ = ${snapshotJson};</script>
<script>${_RD_STORAGE_SHIM}</script>
${scripts.map(s => '<script>' + s + '</script>').join('\n')}
</body>
</html>`;

  return { html, fileName: _safeFileName(snapshot.title) };
}

// ── Guardar con nombre (mismo criterio que _edSaveBlob en js/editor.js) ────
// showSaveFilePicker: Chrome/Edge desktop desde 2020, y desde Chrome 132
// (ene-2025) también en Chrome para Android (incluida una PWA instalada) —
// deja elegir/editar el nombre y avisa de sobrescritura si ya existe, ambos
// gestionados por el propio SO. Sin él (Android con Chrome viejo, Firefox
// Android, Safari…), <a>.click() no abre ningún diálogo — de ahí el modal
// propio de más abajo, con el mismo registro local de "nombres ya
// descargados desde este dispositivo" que usa el editor (misma clave de
// localStorage — comparten origen, así que el registro es el mismo se
// descargue desde el editor o desde el lector).
function _rdFilePickerSupported() {
  return typeof window.showSaveFilePicker === 'function';
}

function _rdSplitNameExt(name) {
  const s = String(name || '');
  const i = s.lastIndexOf('.');
  if (i <= 0) return { base: s, ext: '' };
  return { base: s.slice(0, i), ext: s.slice(i + 1) };
}
function _rdSanitizeFileBase(base) {
  const clean = String(base || '').replace(/[\\/:*?"<>|\x00-\x1F]/g, '_').trim();
  return clean || 'archivo';
}

const _RD_DL_NAMES_KEY = 'cx_downloaded_names';
const _RD_DL_NAMES_MAX = 300;
function _rdDownloadedNamesGet() {
  try {
    const arr = JSON.parse(localStorage.getItem(_RD_DL_NAMES_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}
function _rdDownloadedNameExists(fullName) {
  const norm = fullName.toLowerCase();
  return _rdDownloadedNamesGet().some(n => n.toLowerCase() === norm);
}
function _rdDownloadedNameRemember(fullName) {
  try {
    let arr = _rdDownloadedNamesGet().filter(n => n.toLowerCase() !== fullName.toLowerCase());
    arr.push(fullName);
    if (arr.length > _RD_DL_NAMES_MAX) arr = arr.slice(-_RD_DL_NAMES_MAX);
    localStorage.setItem(_RD_DL_NAMES_KEY, JSON.stringify(arr));
  } catch (e) {}
}

// Modal "¿nombre para el archivo?" — estética oscura/difuminada a juego con
// el resto del lector (mismo lenguaje visual que .page-nav-bar). Resuelve
// con el nombre final, o con null si el usuario cancela.
function _rdPromptSaveName(suggestedName) {
  return new Promise(resolve => {
    const { base: _baseSug, ext } = _rdSplitNameExt(suggestedName);
    document.getElementById('rdSaveNameModal')?.remove();
    document.getElementById('rdDupNameModal')?.remove();

    const ov = document.createElement('div');
    ov.id = 'rdSaveNameModal';
    ov.style.cssText = 'position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.6);';
    ov.innerHTML = `
      <div style="width:100%;max-width:340px;background:rgba(24,24,24,.94);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.2);border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box">
        <h3 style="margin:0;color:#fff;font-size:1.05rem;font-weight:700">${I18n.t('reader_saveAsTitle')}</h3>
        <div>
          <label style="display:block;font-size:.72rem;font-weight:700;color:rgba(255,255,255,.6);text-transform:uppercase;letter-spacing:.05em;margin-bottom:5px">${I18n.t('reader_saveAsLabel')}</label>
          <div style="display:flex;align-items:center;gap:6px">
            <input type="text" id="rdSaveNameInput" inputmode="text" enterkeyhint="done" style="flex:1;min-width:0;box-sizing:border-box;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.25);border-radius:8px;padding:9px 12px;color:#fff;font-size:.95rem;outline:none">
            <span style="font-weight:700;color:rgba(255,255,255,.6);white-space:nowrap">.${ext}</span>
          </div>
        </div>
        <div style="display:flex;gap:10px;margin-top:4px">
          <button class="btn-outline" id="rdSaveNameCancel" style="flex:1;padding:10px 0;cursor:pointer">${I18n.t('cancel')}</button>
          <button class="btn-yellow" id="rdSaveNameOk" style="flex:1;padding:10px 0;cursor:pointer">${I18n.t('reader_saveAsConfirm')}</button>
        </div>
      </div>`;
    document.body.appendChild(ov);

    const input = ov.querySelector('#rdSaveNameInput');
    input.value = _baseSug;
    input.focus();
    input.select();

    const finish = (result) => { ov.remove(); resolve(result); };

    const tryConfirm = () => {
      const base = _rdSanitizeFileBase(input.value);
      const fullName = ext ? `${base}.${ext}` : base;
      if (_rdDownloadedNameExists(fullName)) {
        _rdShowDupNameModal(fullName, {
          onChange: () => { input.focus(); input.select(); },
          onOverwrite: () => { _rdDownloadedNameRemember(fullName); finish(fullName); },
        });
        return;
      }
      _rdDownloadedNameRemember(fullName);
      finish(fullName);
    };

    ov.querySelector('#rdSaveNameOk').addEventListener('click', tryConfirm);
    ov.querySelector('#rdSaveNameCancel').addEventListener('click', () => finish(null));
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); tryConfirm(); }
      if (e.key === 'Escape') { finish(null); }
    });
  });
}

// Aviso "ya existe" — mismo patrón que _rdPromptSaveName, apilado encima.
function _rdShowDupNameModal(fullName, { onChange, onOverwrite }) {
  document.getElementById('rdDupNameModal')?.remove();
  const ov = document.createElement('div');
  ov.id = 'rdDupNameModal';
  ov.style.cssText = 'position:fixed;inset:0;z-index:10001;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.6);';
  ov.innerHTML = `
    <div style="width:100%;max-width:340px;background:rgba(24,24,24,.96);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.2);border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box">
      <h3 style="margin:0;color:#fff;font-size:1rem;font-weight:700">${I18n.t('reader_dupNameTitle')}</h3>
      <p style="margin:0;color:rgba(255,255,255,.75);font-size:.85rem;line-height:1.5">${I18n.t('reader_dupNameMsg', { name: fullName.replace(/</g,'&lt;') })}</p>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:4px">
        <button class="btn-outline" id="rdDupNameChange" style="width:100%;padding:10px 0;cursor:pointer">${I18n.t('reader_dupNameChange')}</button>
        <button class="btn-yellow" id="rdDupNameOverwrite" style="width:100%;padding:10px 0;cursor:pointer">${I18n.t('reader_dupNameOverwrite')}</button>
      </div>
    </div>`;
  document.body.appendChild(ov);
  ov.querySelector('#rdDupNameChange').addEventListener('click', () => { ov.remove(); onChange(); });
  ov.querySelector('#rdDupNameOverwrite').addEventListener('click', () => { ov.remove(); onOverwrite(); });
}

async function _downloadStandaloneBundle(pre) {
  const bundle = await _buildStandaloneBundle(pre);
  if (!bundle) return false;
  return _saveStandaloneBlob(new Blob([bundle.html], { type: 'text/html' }), bundle.fileName);
}

// Guarda el archivo ya construido en el dispositivo → true si se ha guardado, false si se ha cancelado.
async function _saveStandaloneBlob(blob, fileName) {

  if (_rdFilePickerSupported()) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: fileName,
        types: [{ description: I18n.t('reader_htmlFileDesc'), accept: { 'text/html': ['.html'] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return true; // descargado con éxito via picker
    } catch (e) {
      if (e.name === 'AbortError') return false; // usuario canceló → ni método clásico ni aviso de «descargado»
      // cualquier otro error: caer al método clásico
    }
  }

  // Fallback: pedir nombre con modal propio, porque <a>.click() no abre
  // ningún diálogo del sistema ni evita sobrescrituras silenciosas.
  const finalName = await _rdPromptSaveName(fileName);
  if (finalName === null) return false; // usuario canceló el nombre

  const url = URL.createObjectURL(blob);
  const a   = document.createElement('a');
  a.href = url;
  a.download = finalName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}

// ── COMPARTIR UNA OBRA DEL DISPOSITIVO COMO ARCHIVO (v42.82) ──────────
// Web Share API con archivo (navigator.canShare/share, la vía estándar del móvil). Primero se crea el archivo y luego
// se comparte desde un botón: share() exige un toque reciente y crearlo tarda. Chrome admite hasta 50 MB; si el
// archivo pesa más o el navegador no comparte archivos, se guarda en el dispositivo.
const RD_SHARE_MAX = 50 * 1024 * 1024;
const _RD_SHARE_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">' +
  '<path d="M6 12l12-6M6 12l12 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
  '<circle cx="6" cy="12" r="2.8"/><circle cx="18" cy="6" r="2.8"/><circle cx="18" cy="18" r="2.8"/></svg>';
let _rdBundle = null; // archivo ya creado en esta lectura (no se vuelve a construir)

function _rdShareSheet() {
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const ov = mk('div', 'rd-sheet');
  ov.id = 'rdShareFile';
  ov.setAttribute('role', 'dialog');
  ov.setAttribute('aria-modal', 'true');
  const box = mk('div', 'rd-sheet-box'), msg = mk('p', 'rd-sheet-msg'), row = mk('div', 'rd-sheet-actions');
  msg.setAttribute('aria-live', 'polite');
  box.append(mk('h3', '', I18n.t('reader_shareFileTitle')), msg, row);
  ov.appendChild(box);
  const close = () => ov.remove();
  // las teclas de la ventana son suyas: el lector no pasa de hoja con ellas
  ov.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') close(); });
  const button = (label, cls, fn) => {
    const b = mk('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', e => { e.stopPropagation(); fn(); });
    row.appendChild(b);
    return b;
  };
  document.body.appendChild(ov);
  return { ov, msg, row, close, button };
}

async function _rdShareFile() {
  if (document.getElementById('rdShareFile')) return;
  const s = _rdShareSheet();
  s.msg.textContent = I18n.t('reader_shareFileBuilding');
  s.button(I18n.t('cancel'), 'btn-outline', s.close).focus();
  try {
    if (!_rdBundle) {
      const b = await _buildStandaloneBundle();
      if (!b) throw new Error('no se han podido reunir las hojas');
      _rdBundle = new File([b.html], b.fileName, { type: 'text/html' });
    }
  } catch (err) {
    console.error('[compartir] error al crear el archivo:', err);
    s.msg.textContent = I18n.t('reader_shareFileFail');
    return;
  }
  if (!s.ov.isConnected) return; // cerrada mientras se creaba: queda creado para la próxima
  const file = _rdBundle;
  const size = Math.max(0.1, file.size / 1048576).toLocaleString(I18n.getLang(), { maximumFractionDigits: 1 });
  let can = false;
  try { can = !!(navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch (_) {}
  const send = can && file.size <= RD_SHARE_MAX;
  s.msg.textContent = I18n.t('reader_shareFileReady', { size }) +
    (send ? '' : ' ' + I18n.t(can ? 'reader_shareFileTooBig' : 'reader_shareFileNoShare'));
  s.row.textContent = '';
  let first = null;
  if (send) first = s.button(I18n.t('reader_shareFileSend'), 'btn-yellow', async () => {
    try { await navigator.share({ files: [file], title: RS._workTitle || file.name }); s.close(); }
    catch (e) { if (e && e.name !== 'AbortError') s.msg.textContent = I18n.t('reader_shareFileSendFail'); }
  });
  const save = s.button(I18n.t('reader_shareFileSave'), send ? 'btn-outline' : 'btn-yellow', async () => {
    s.close();
    try { if (await _saveStandaloneBlob(file, file.name)) _readerToast(I18n.t('reader_shareFileSaved'), 3500); }
    catch (err) { console.error('[compartir] error al guardar:', err); _readerToast(I18n.t('reader_downloadFail'), 3000); }
  });
  s.button(I18n.t('reader_closeLabel'), 'btn-outline', s.close);
  (first || save).focus();
}

// ── BOTÓN DE DESCARGA OFFLINE ─────────────────────────────────
// Disponible para cualquier obra cargada por red (RS._workId +
// RS._sourcePanels — publicada o borrador, ver loadWork/loadDraft): no en
// una sesión que ya está viendo una copia offline/standalone (no hay red
// para descargar nada nuevo) ni embebida en un iframe ajeno. Se llama una
// vez desde startReader().
//
// Cada clic hace DOS cosas: guarda una copia en IndexedDB de este mismo
// dispositivo (para releer el mismo enlace más tarde, con o sin red) Y
// descarga el archivo .html autocontenido para distribuir fuera de la app
// (Alberto). Una sola acción cubre ambos usos.
async function _setupOfflineBtn() {
  const btn = document.getElementById('offlineDlBtn');
  if (!btn) return;
  if (!RS._workId || RS._isOfflineSession || RS.isEmbed) return;
  btn.classList.remove('hidden');

  if (RS._localKey) { // v42.82: obra del dispositivo (ya está aquí) → el botón la comparte como archivo
    btn.innerHTML = _RD_SHARE_ICON;
    btn.setAttribute('data-i18n-aria', 'reader_shareFileTitle');
    btn.setAttribute('aria-label', I18n.t('reader_shareFileTitle'));
    btn.title = I18n.t('reader_shareFileTitle');
    btn.addEventListener('touchend', e => { e.stopPropagation(); }, { passive: false });
    btn.addEventListener('click', e => { e.stopPropagation(); _rdShareFile(); });
    return;
  }

  const _refreshState = async () => {
    const has = await _offlineHas(RS._workId);
    btn.textContent = has ? '\u2713' : '\u2B07'; // ✓ : ⬇
    btn.classList.toggle('offline-dl-saved', !!has);
    btn.title = has
      ? I18n.t('reader_alreadyDownloadedTitle')
      : I18n.t('reader_downloadOfflineTitle');
  };
  await _refreshState();

  btn.addEventListener('touchend', e => { e.stopPropagation(); }, { passive: false });
  btn.addEventListener('click', async e => {
    e.stopPropagation();
    if (btn.disabled) return;
    btn.disabled = true;
    btn.textContent = '\u2026'; // …
    try {
      const snapshot = await _buildOfflineSnapshot();
      if (snapshot) {
        await _offlineSave(RS._workId, snapshot);
        const _downloaded = await _downloadStandaloneBundle(snapshot);   // v42.27: la misma instantánea (no se vuelve a construir)
        if (_downloaded) _readerToast(I18n.t('reader_downloadedToast'), 3500);
      } else {
        _readerToast(I18n.t('reader_downloadPrepareFail'), 3000);
      }
    } catch(err) {
      console.error('[offline] error al descargar:', err);
      _readerToast(I18n.t('reader_downloadFail'), 3000);
    }
    await _refreshState();
    btn.disabled = false;
  });
}


// ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
// v42.43 — TINTA HD CON DEFINICIÓN (gemelo del visor interno del editor: ver «VISOR INTERNO: LA TINTA HD…» en editor.js)
// Alberto: la tinta a mano guardada a más resolución que la hoja (p. ej. la de las uniones) se veía «rateada» al previsualizar. El lector
// tenía el mismo problema: lienzo de 1× (pw×ph) estirado por CSS + drawImage que reduce el bitmap HD con filtro bilineal SIN prefiltrado
// (por encima de ~2× de reducción se saltan píxeles → contornos dentados y rayados que se emborronan). Solución estándar (visores de
// mapas, de imágenes, motores de juego):
//   1) lienzo a la resolución REAL de pantalla (tamaño CSS × devicePixelRatio) solo en las hojas con tinta HD —las demás, EXACTAMENTE como
//      siempre—; todo el dibujo del lector sigue escrito en píxeles de hoja: el contexto lleva la base setTransform(kx,0,0,ky,0,0);
//   2) mipmaps: el bitmap se reduce por mitades sucesivas hasta quedar a menos de 2× de lo que se va a pintar (cadena en caché por imagen;
//      se libera al soltar la hoja de memoria, ver _plEvict).
// ?rdhi=0 lo desactiva todo (A/B y diagnóstico).
// ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
const RD_HI_MAX_PX = 6e6;        // tope de píxeles del lienzo de una hoja HD (≈ 24 MB); una hoja de 360×780 llega a ×4,6
const RD_HI_MAX_K  = 4;          // y nunca más de ×4 por lado
const _rMipMap = new WeakMap();  // imagen de tinta → { lv: [original, ½, ¼, …] }
function _rHiOff() { return _PL_QS.get('rdhi') === '0'; }

// Densidad de la tinta más fina de la hoja: píxeles de bitmap por píxel de hoja (1 = nada HD). Se recuerda por juego de imágenes.
function _rInkDensity(panel, pw, ph) {
  const imgs = panel.layerImgs, layers = panel.layers;
  if (!imgs || !imgs.length || !layers) return 1;
  const key = pw + 'x' + ph;
  if (panel._inkDImgs === imgs && panel._inkDKey === key) return panel._inkD;
  let d = 1, pend = false;
  for (let j = 0; j < layers.length; j++) {
    const l = layers[j];
    if (!l || l.hidden || (l.type !== 'stroke' && l.type !== 'draw')) continue;
    const im = imgs[j];
    if (!im) continue;
    const nw = im.naturalWidth || im.width, nh = im.naturalHeight || im.height;
    if (!nw || !nh) { pend = true; continue; }          // aún sin decodificar: no se recuerda
    const w = l.type === 'draw' ? pw : (l.width || 1) * pw, h = l.type === 'draw' ? ph : (l.height || 1) * ph;
    if (w > 0 && h > 0) d = Math.max(d, nw / w, nh / h);
  }
  if (!pend) { panel._inkDImgs = imgs; panel._inkDKey = key; panel._inkD = d; }
  return d;
}
// Factor de resolución del lienzo de la hoja pi cuando se ve a cssW px CSS de ancho: 1 = el de siempre (pw×ph); > 1 = hoja con tinta HD.
function _rPanelK(pi, cssW, anySt) {   // anySt (v42.56): también para una hoja que aún se prepara (el precalentado del desenfoque necesita saber qué lienzo tendrá)
  if (_rHiOff()) return 1;
  const panel = RS.panels[pi];
  if (!panel || panel.isCredits || (!anySt && panel._st && panel._st !== 'ready')) return 1;
  // Modo scroll: cada lienzo HD pesa varios MB, así que solo la hoja que se ve y sus contiguas lo llevan (las demás, 1× como siempre);
  // al cambiar de hoja, _plSlides (tras cada llegada) sube/baja el tamaño de las que entran/salen de esta ventana.
  if (RS._scroll && RS._cur != null && Math.abs(pi - RS._cur) > 1) return 1;
  const { pw, ph } = _panelDims(pi);
  const d = _rInkDensity(panel, pw, ph);
  if (d <= 1.05 || !(cssW > 0)) return 1;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  let k = Math.min(cssW * dpr / pw, d, RD_HI_MAX_K);
  k = Math.min(k, Math.sqrt(RD_HI_MAX_PX / (pw * ph)));
  return k > 1.05 ? k : 1;
}
// Tamaño (px) que debe tener el lienzo de la hoja pi y su escala sobre píxeles de hoja.
function _rBacking(pi, cssW, anySt) {
  const { pw, ph } = _panelDims(pi);
  const k = _rPanelK(pi, cssW, anySt);
  if (k === 1) return { w: pw, h: ph, kx: 1, ky: 1 };
  const w = Math.round(pw * k), h = Math.round(ph * k);
  return { w, h, kx: w / pw, ky: h / ph };
}
// Deja el lienzo c de la hoja pi a su tamaño, con la base de coordenadas en píxeles de hoja si es HD (reasignar width/height deja el
// contexto en su estado inicial, de ahí que la base se vuelva a poner aquí). cssW: ancho CSS con que se verá (por defecto el de su style).
function _rSizeCanvas(c, pi, cssW) {
  const b = _rBacking(pi, cssW != null ? cssW : (parseFloat(c.style.width) || 0));
  if (c.width !== b.w || c.height !== b.h) { c.width = b.w; c.height = b.h; }
  if (b.kx !== 1 || b.ky !== 1) c.getContext('2d').setTransform(b.kx, 0, 0, b.ky, 0, 0);
  return b;
}
// Nivel L de la cadena de mipmaps de `src` (0 = el original). Cada nivel es la mitad del anterior con un solo drawImage a ½ exacto: el
// muestreo bilineal cae justo entre 4 píxeles = promedio de área 2×2, sin saltarse ninguno.
function _rMipLevel(src, L) {
  let e = _rMipMap.get(src);
  if (!e) { e = { lv: [src] }; _rMipMap.set(src, e); }
  for (let i = e.lv.length; i <= L; i++) {
    const p = e.lv[i - 1];
    const sw = p.naturalWidth || p.width, sh = p.naturalHeight || p.height;
    if (!sw || !sh) return src;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sw / 2)); c.height = Math.max(1, Math.round(sh / 2));
    c.getContext('2d').drawImage(p, 0, 0, sw, sh, 0, 0, c.width, c.height);
    e.lv[i] = c;
  }
  return e.lv[L] || src;
}
function _rMipFree(src) {
  const e = src && _rMipMap.get(src);
  if (!e) return;
  for (let i = 1; i < e.lv.length; i++) { const c = e.lv[i]; if (c) { try { c.width = 0; c.height = 0; } catch (_) {} } }
  _rMipMap.delete(src);
}
// Qué bitmap pasar a drawImage para pintar `img` en un rectángulo de w×h px de hoja con la transformación actual de `ctx`: la propia
// imagen si la reducción es < 2× (filtro bilineal normal, igual que siempre) o el nivel de mipmap que la deja entre 1× y 2×.
function _rInkSrc(ctx, img, w, h) {
  try {
    if (!ctx.getTransform || _rHiOff()) return img;
    const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
    if (!nw || !nh) return img;
    const m = ctx.getTransform();
    const dw = w * Math.hypot(m.a, m.b), dh = h * Math.hypot(m.c, m.d);   // tamaño que tendrá en píxeles del lienzo destino
    if (!(dw > 0 && dh > 0)) return img;
    const L = Math.min(6, Math.floor(Math.log2(Math.max(nw / dw, nh / dh))));
    if (!(L >= 1)) return img;
    const lv = _rMipLevel(img, L);
    if (lv !== img) ctx.imageSmoothingQuality = 'high';   // el resto de la reducción (<2×) con el mejor filtro que ofrezca el navegador
    return lv;
  } catch (_) { return img; }
}

// ── TAMAÑO DEL CANVAS ─────────────────────────────────────────
function _panelDims(idx) {
  const isH = (RS.panels[idx]?.orientation || 'v') === 'h';
  return { pw: isH ? ED_PAGE_H : ED_PAGE_W, ph: isH ? ED_PAGE_W : ED_PAGE_H };
}

// Tamaño con que se ve la hoja pi (px CSS) y medidas de la ventana. v42.56: sacado de _resizeCanvas, sin cambiar ni una cuenta, para que
// el precalentado del desenfoque sepa qué lienzo (y qué escala del contexto) tendrá una hoja antes de mostrarla.
function _rDisplayDims(pi) {
  const panel = RS.panels[pi];
  const { pw, ph } = _panelDims(pi);

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // Panel de créditos: escalar como vertical normal (contain)
  // Hojas horizontales reales: llenar toda la altura
  const isHorizPanel = pw > ph && !panel?.isCredits;

  let scale;
  if (isHorizPanel) {
    scale = vh / ph;
    if (pw * scale > vw * 1.5) scale = vw / pw;
  } else {
    scale = Math.min(vw / pw, vh / ph);
  }
  scale = _capScaleTabletPC(scale, vw, vh);

  return { pw, ph, vw, vh, dw: Math.round(pw * scale), dh: Math.round(ph * scale) };
}

function _resizeCanvas() {
  const { pw, ph, vw, vh, dw, dh } = _rDisplayDims(RS.idx);
  // v42.43: hoja con tinta HD → lienzo a resolución de pantalla (ver «TINTA HD CON DEFINICIÓN»); las demás, lo de siempre:
  // reasignar pw×ph (lo que además limpia el lienzo en cada llamada).
  const _hb = _rBacking(RS.idx, dw);
  if (_hb.kx === 1 && _hb.ky === 1) { RS.canvas.width = pw; RS.canvas.height = ph; }
  else _rSizeCanvas(RS.canvas, RS.idx, dw);
  RS.canvas.style.width  = dw + 'px';
  RS.canvas.style.height = dh + 'px';
  RS.canvas.style.left   = Math.round((vw - dw) / 2) + 'px';
  RS.canvas.style.top    = Math.round((vh - dh) / 2) + 'px';
  RS.canvas.style.touchAction = 'manipulation';
  // Zoom del contenido: nunca debe sobrevivir a un cambio de hoja (ni a un
  // redimensionado de ventana, que recalcula las dimensiones base sobre las
  // que se apoya el transform) — pedido explícito de Alberto.
  _rzReset(RS.canvas);
  _positionBtns();

}

// ── DESENFOQUE (v42.51) ───────────────────────────────────────
// layer.defocus = 0…100 (ausente o 0 = nítido), igual que layer.opacity = 0…1. El dibujado lo hace CxDefocus (js/defocus.js): el mismo
// módulo que el editor y el visor interno, así que todo se ve igual. Los fotogramas de una animación llevan el suyo (_frames[fi].defocus).
function _rDf(o) { return (o && o.defocus > 0 && window.CxDefocus) ? Math.min(100, +o.defocus) : 0; }

// Grupo de la caché de desenfoques (js/defocus.js) al que pertenece una hoja: un objeto propio (no la hoja misma, para no crear ciclos
// en nada que serialice la hoja o sus capas). Todo lo que se guarda de ella se suelta junto con CxDefocus.release (ver _plEvict).
function _rGrpOf(panel) { return panel._dfGrp || (panel._dfGrp = {}); }

// ── PINTADO DE UNA CAPA + PLAN DE SU CACHÉ DE DESENFOQUE (v42.56) ──────────────────────────────────────────────
// Antes eran cerraduras dentro de _render(). Ahora son una función de módulo para poder usarlas también desde el precalentado del
// desenfoque (_plWarmBlur), que "pinta" en un contexto de mentira (CxDefocus.warmCtx) solo para dejar lista la caché antes de que la hoja
// se vea. pw×ph: tamaño de la hoja en píxeles de hoja. Devuelve { paint(ctx, layer, j), plan(layer, j), run(ctx, layer, j, df) }.
function _rLayerKit(panel, pw, ph) {
  const layerImgs = panel.layerImgs || [];
  // v42.51 — el cuerpo del bucle es ahora una función que recibe el contexto: así una capa con desenfoque (layer.defocus 0-100,
  // módulo común js/defocus.js, el mismo del editor) se pinta en el contexto que le da CxDefocus.run (el propio o un auxiliar).
  const _rPaintLayer = (ctx, layer, j) => {
    const type = layer.type;
    if (layer.hidden) return; // capa oculta: no renderizar en el lector
    if (type === 'gif') {
      if (!layer._gifReady || !layer._gifOc) return;
      ctx.save();
      ctx.globalAlpha = layer.opacity !== undefined ? layer.opacity : 1;
      const _gx = (layer._pathCurX != null ? layer._pathCurX : (layer.x || 0.5)) * pw;
      const _gy = (layer._pathCurY != null ? layer._pathCurY : (layer.y || 0.5)) * ph;
      const _gw = (layer.width  || 0.5) * pw;
      const _gh = (layer.height || 0.5) * ph;
      const _gr = ((layer.rotation || 0) + _layerPathRotDeg(layer)) * Math.PI / 180;
      ctx.translate(_gx, _gy);
      if (_gr) ctx.rotate(_gr);
      ctx.drawImage(layer._gifOc, -_gw/2, -_gh/2, _gw, _gh);
      ctx.restore();
      return;
    }
    if (type === 'fill' || type === 'pencil' || type === 'watercolor' || type === 'oil') {
      const img = layerImgs[j];
      if (!img) return;
      ctx.save();
      ctx.globalAlpha = layer.opacity !== undefined ? layer.opacity : 1;
      // SF: el fill tiene x/y/width/height/rotation — igual que StrokeLayer.
      // Renderizar con translate+rotate+drawImage centrado en (x*pw, y*ph).
      const _fx = (layer._pathCurX != null ? layer._pathCurX : (layer.x != null ? layer.x : 0.5)) * pw;
      const _fy = (layer._pathCurY != null ? layer._pathCurY : (layer.y != null ? layer.y : 0.5)) * ph;
      const _fw = (layer.width  != null ? layer.width  : 1) * pw;
      const _fh = (layer.height != null ? layer.height : 1) * ph;
      const _fr = ((layer.rotation || 0) + _layerPathRotDeg(layer)) * Math.PI / 180;
      ctx.translate(_fx, _fy);
      if (_fr) ctx.rotate(_fr);
      ctx.drawImage(img, -_fw / 2, -_fh / 2, _fw, _fh);
      ctx.restore();
      return;
    }
    if (type === 'image' || type === 'draw' || type === 'stroke') {
      // APNG animado
      if (type === 'image' && layer._animReady && layer._animOc) {
        const x=(layer._pathCurX != null ? layer._pathCurX : (layer.x||0.5))*pw;
        const y=(layer._pathCurY != null ? layer._pathCurY : (layer.y||0.5))*ph;
        const w=(layer.width||1)*pw, h=(layer.height||1)*ph;
        const rot=((layer.rotation||0) + _layerPathRotDeg(layer))*Math.PI/180;
        ctx.save(); ctx.globalAlpha=layer._animFadeOpacity!=null?layer._animFadeOpacity:(layer.opacity!==undefined?layer.opacity:1);
        ctx.translate(x,y); if(rot)ctx.rotate(rot);
        ctx.drawImage(layer._animOc,-w/2,-h/2,w,h); ctx.restore(); return;
      }
      const img = layerImgs[j];
      if (!img) return;
      ctx.save();
      ctx.globalAlpha = layer.opacity !== undefined ? layer.opacity : 1;
      if (type === 'image' && layer._blendMode) ctx.globalCompositeOperation = layer._blendMode;
      if (type === 'image' || type === 'stroke') {
        const x = ((type==='stroke'||type==='image') && layer._pathCurX!=null ? layer._pathCurX : (layer.x||0.5)) * pw;
        const y = ((type==='stroke'||type==='image') && layer._pathCurY!=null ? layer._pathCurY : (layer.y||0.5)) * ph;
        const w = (layer.width  || 1) * pw;
        const h = (layer.height || 1) * ph;
        const rot = (layer.rotation || 0) + _layerPathRotDeg(layer);
        ctx.translate(x, y);
        if (rot) ctx.rotate(rot * Math.PI / 180);
        ctx.drawImage(type === 'stroke' ? _rInkSrc(ctx, img, w, h) : img, -w / 2, -h / 2, w, h); // v42.43: la tinta a mano HD se reduce con mipmaps
      } else {
        // draw: aplicar offset de motion path si existe
        if (layer._pathCurX != null) {
          ctx.translate((layer._pathCurX - (layer.x||0.5)) * pw,
                        (layer._pathCurY - (layer.y||0.5)) * ph);
        }
        ctx.drawImage(_rInkSrc(ctx, img, pw, ph), 0, 0, pw, ph);   // v42.43: ídem (formato antiguo, hoja entera)
      }
      ctx.restore();
    } else if (type === 'shape') {
      ctx.save();
      ctx.globalAlpha = layer.opacity !== undefined ? layer.opacity : 1;
      const x = (layer._pathCurX != null ? layer._pathCurX : (layer.x||0.5)) * pw;
      const y = (layer._pathCurY != null ? layer._pathCurY : (layer.y||0.5)) * ph;
      const w = (layer.width || 0.3) * pw, h = (layer.height || 0.2) * ph;
      const rot = ((layer.rotation || 0) + _layerPathRotDeg(layer)) * Math.PI / 180;
      ctx.translate(x, y);
      if (rot) ctx.rotate(rot);
      if (layer.renderDataUrl && layerImgs[j]) {
        // Shape con cornerRadii: usar bitmap fiel
        const _pad = layer._renderPad || 0;
        ctx.drawImage(layerImgs[j], -w/2-_pad, -h/2-_pad, w+_pad*2, h+_pad*2);
      } else {
        ctx.lineJoin = 'round';
        ctx.beginPath();
        if (layer.shape === 'ellipse') ctx.ellipse(0, 0, w/2, h/2, 0, 0, Math.PI*2);
        else ctx.rect(-w/2, -h/2, w, h);
        if (layer.fillColor && layer.fillColor !== 'none') { ctx.fillStyle = _rdFillStyle(ctx, layer, w, h); ctx.fill(); }
        if ((layer.lineWidth || 0) > 0) { ctx.strokeStyle = layer.color || '#000'; ctx.lineWidth = layer.lineWidth; ctx.stroke(); }
      }
      ctx.restore();
    } else if (type === 'line' && layer.points && layer.points.length >= 2) {
      ctx.save();
      ctx.globalAlpha = layer.opacity !== undefined ? layer.opacity : 1;
      const x = (layer._pathCurX != null ? layer._pathCurX : (layer.x||0.5)) * pw;
      const y = (layer._pathCurY != null ? layer._pathCurY : (layer.y||0.5)) * ph;
      const w = (layer.width  || 0.3) * pw, h = (layer.height || 0.2) * ph;
      const rot = ((layer.rotation || 0) + _layerPathRotDeg(layer)) * Math.PI / 180;
      ctx.translate(x, y);
      if (rot) ctx.rotate(rot);
      // Si tiene renderDataUrl (línea con curvas), usarlo directamente
      if (layer.renderDataUrl && layerImgs[j]) {
        const _pw2 = pw, _ph2 = ph;
        // El bitmap cubre w+2*pad × h+2*pad centrado en el objeto
        const _bw = (layer.width || 0.3) * _pw2 + (layer._renderPad||0)*2;
        const _bh = (layer.height || 0.2) * _ph2 + (layer._renderPad||0)*2;
        ctx.drawImage(layerImgs[j], -_bw/2, -_bh/2, _bw, _bh);
      } else {
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        // Dividir points en contornos por null
        const _rContours = []; let _rCur = [];
        for(const p of layer.points){ if(p===null){ if(_rCur.length>=2) _rContours.push(_rCur); _rCur=[]; } else _rCur.push(p); }
        if(_rCur.length>=2) _rContours.push(_rCur);
        if(_rContours.length > 1){
          // Múltiples contornos → evenodd
          const _rPath = new Path2D();
          for(const c of _rContours){
            _rPath.moveTo(c[0].x*pw, c[0].y*ph);
            for(let i=1;i<c.length;i++) _rPath.lineTo(c[i].x*pw, c[i].y*ph);
            _rPath.closePath();
          }
          if (layer.fillColor && layer.fillColor !== 'none') { ctx.fillStyle = _rdFillStyle(ctx, layer, w, h); ctx.fill(_rPath, 'evenodd'); }
          if ((layer.lineWidth || 0) > 0) { ctx.strokeStyle = layer.color || '#000'; ctx.lineWidth = layer.lineWidth; ctx.stroke(_rPath); }
        } else {
          ctx.beginPath();
          const _pts0 = _rContours[0] || [];
          if(_pts0.length){ ctx.moveTo(_pts0[0].x*pw, _pts0[0].y*ph); for(let i=1;i<_pts0.length;i++) ctx.lineTo(_pts0[i].x*pw, _pts0[i].y*ph); }
          if (layer.closed) ctx.closePath();
          if (layer.closed && layer.fillColor && layer.fillColor !== 'none') { ctx.fillStyle = _rdFillStyle(ctx, layer, w, h); ctx.fill(); }
          if ((layer.lineWidth || 0) > 0) { ctx.strokeStyle = layer.color || '#000'; ctx.lineWidth = layer.lineWidth; ctx.stroke(); }
        }
      }
      ctx.restore();
    }
    // bubble/text: siempre gestionado por _drawTexts (forma + texto juntos, con sequential)
  };
  // v42.55 — CACHÉ DE DESENFOQUES. Cada repintado de la hoja (uno por fotograma de cualquier animación) volvía a desenfocar todas las
  // capas desenfocadas; CxDefocus las guarda como bitmap (a menor resolución, con tope de memoria; ver js/defocus.js) y solo las
  // rehace si cambia algo que no sea posición/giro. Aquí se dice, por tipo de capa, dónde está su pivote y giro (los MISMOS cálculos que
  // _rPaintLayer: posición con _pathCurX/Y de la trayectoria, tamaño, giro + giro de trayectoria), cuál es su opacidad, qué fotograma/imagen
  // tiene y qué rectángulo ocupa como máximo. null = esa capa no se guarda (se pinta como siempre).
  // v42.56 — (1) group: la hoja dueña; las entradas no caducan por tiempo y se sueltan juntas al soltar la hoja (_plEvict).
  //          (2) neutral: en las capas de UN solo dibujo (imagen, fotograma, trazo…) el bitmap se guarda sin opacidad y esta se aplica al
  //              pintarlo (desenfocar α·L = α·desenfocar L): un fundido ya no obliga a desenfocar en cada fotograma. Formas y líneas llevan
  //              varios trazos con su opacidad cada uno y siguen guardando la opacidad dentro.
  //          (3) GIF / animación: la clave de imagen es la lista de fotogramas (no el lienzo, que se reutiliza) y el fotograma va en la firma,
  //              así que el precalentado (_plWarmBlur) puede dejar listos todos los fotogramas antes de que se vea la hoja. Los APNG nativos
  //              (_animSeq: fotogramas que pueden llegar tarde, con el lienzo por detrás de _animIdx) no se guardan.
  //          (4) cajas ajustadas al rectángulo girado (antes el círculo que lo envuelve: bitmaps hasta ~2,6× más grandes).
  const _rOk = im => !!im && (im.naturalWidth === undefined || (im.complete && im.naturalWidth > 0)) ? 1 : 0;
  const _rCirc = (x, y, w, h, extra) => { const r = Math.hypot(w, h) / 2 + extra; return { x: x - r, y: y - r, w: 2 * r, h: 2 * r }; };
  const _rBox = (x, y, w, h, rotDeg, extra) => {
    const th = (rotDeg || 0) * Math.PI / 180, ca = Math.abs(Math.cos(th)), sa = Math.abs(Math.sin(th));
    const ex = (Math.abs(w) * ca + Math.abs(h) * sa) / 2 + extra, ey = (Math.abs(w) * sa + Math.abs(h) * ca) / 2 + extra;
    return { x: x - ex, y: y - ey, w: 2 * ex, h: 2 * ey };
  };
  // Pinta la capa SIN su opacidad (ni la de un fundido): lo que se guarda en la caché de las capas de un solo dibujo.
  const _rNeutral = (layer, j) => c => {
    const hO = Object.prototype.hasOwnProperty.call(layer, 'opacity'), o = layer.opacity;
    const hF = Object.prototype.hasOwnProperty.call(layer, '_animFadeOpacity'), f = layer._animFadeOpacity;
    layer.opacity = 1; layer._animFadeOpacity = null;
    try { _rPaintLayer(c, layer, j); }
    finally {
      if (hO) layer.opacity = o; else delete layer.opacity;
      if (hF) layer._animFadeOpacity = f; else delete layer._animFadeOpacity;
    }
  };
  const _rDfPlan = (layer, j) => {
    const type = layer.type, opa = layer.opacity !== undefined ? layer.opacity : 1, pr = _layerPathRotDeg(layer);
    const cx = layer._pathCurX, cy = layer._pathCurY;
    let x, y, w, h, rot = 0, a = opa, sig, src = null, bounds, one = false;
    if (type === 'gif') {
      if (!layer._gifReady || !layer._gifOc || !layer._gifFrames) return null;
      x = (cx != null ? cx : (layer.x || 0.5)) * pw; y = (cy != null ? cy : (layer.y || 0.5)) * ph;
      w = (layer.width || 0.5) * pw; h = (layer.height || 0.5) * ph;
      rot = (layer.rotation || 0) + pr; src = layer._gifFrames; sig = 'g' + layer._gifIdx + '|' + w + 'x' + h;
      bounds = _rBox(x, y, w, h, rot, 2); one = true;
    } else if (type === 'fill' || type === 'pencil' || type === 'watercolor' || type === 'oil') {
      const img = layerImgs[j]; if (!img) return null;
      x = (cx != null ? cx : (layer.x != null ? layer.x : 0.5)) * pw; y = (cy != null ? cy : (layer.y != null ? layer.y : 0.5)) * ph;
      w = (layer.width != null ? layer.width : 1) * pw; h = (layer.height != null ? layer.height : 1) * ph;
      rot = (layer.rotation || 0) + pr; src = img; sig = 'f' + _rOk(img) + '|' + w + 'x' + h;
      bounds = _rBox(x, y, w, h, rot, 2); one = true;
    } else if (type === 'image' && layer._animReady && layer._animOc) {          // APNG / animación por instrucciones
      x = (cx != null ? cx : (layer.x || 0.5)) * pw; y = (cy != null ? cy : (layer.y || 0.5)) * ph;
      w = (layer.width || 1) * pw; h = (layer.height || 1) * ph;
      rot = (layer.rotation || 0) + pr;
      // v42.57: el APNG por secuencia (_animSeq) sigue sin caché, pero sí lleva su caja: el desenfoque «en vivo» solo trabaja en su zona y no hace nada fuera de la hoja
      if (layer._animSeq || !layer._animFrames) return { bounds: _rBox(x, y, w, h, rot, 2), cache: null };
      src = layer._animFrames; sig = 'a' + layer._animIdx + '|' + w + 'x' + h;
      if (layer._animFadeOpacity != null) a = layer._animFadeOpacity;
      bounds = _rBox(x, y, w, h, rot, 2); one = true;
    } else if (type === 'image' || type === 'stroke') {
      const img = layerImgs[j]; if (!img) return null;
      x = (cx != null ? cx : (layer.x || 0.5)) * pw; y = (cy != null ? cy : (layer.y || 0.5)) * ph;
      w = (layer.width || 1) * pw; h = (layer.height || 1) * ph;
      rot = (layer.rotation || 0) + pr; src = img; sig = 'i' + _rOk(img) + '|' + w + 'x' + h;
      bounds = _rBox(x, y, w, h, rot, 2); one = true;
    } else if (type === 'draw') {                                                 // tinta de hoja entera (formato antiguo): solo se desplaza
      const img = layerImgs[j]; if (!img) return null;
      x = cx != null ? (cx - (layer.x || 0.5)) * pw : 0; y = cx != null ? (cy - (layer.y || 0.5)) * ph : 0;
      src = img; sig = 'd' + _rOk(img);
      bounds = { x: x - 2, y: y - 2, w: pw + 4, h: ph + 4 }; one = true;
    } else if (type === 'shape') {
      x = (cx != null ? cx : (layer.x || 0.5)) * pw; y = (cy != null ? cy : (layer.y || 0.5)) * ph;
      w = (layer.width || 0.3) * pw; h = (layer.height || 0.2) * ph;
      rot = (layer.rotation || 0) + pr;
      const bm = layer.renderDataUrl && layerImgs[j], pad = bm ? (layer._renderPad || 0) : 0;
      src = bm ? layerImgs[j] : null; sig = 'sh' + (bm ? _rOk(bm) : 'v') + '|' + w + 'x' + h;
      bounds = _rCirc(x, y, w + 2 * pad, h + 2 * pad, (layer.lineWidth || 0) + 4);
    } else if (type === 'line' && layer.points && layer.points.length >= 2) {
      x = (cx != null ? cx : (layer.x || 0.5)) * pw; y = (cy != null ? cy : (layer.y || 0.5)) * ph;
      w = (layer.width || 0.3) * pw; h = (layer.height || 0.2) * ph;
      rot = (layer.rotation || 0) + pr;
      const bm = layer.renderDataUrl && layerImgs[j];
      if (bm) {
        const pad = layer._renderPad || 0;
        src = bm; sig = 'lb' + _rOk(bm) + '|' + w + 'x' + h;
        bounds = _rCirc(x, y, w + 2 * pad, h + 2 * pad, 4);
      } else {                                                                  // puntos sueltos, en fracciones de hoja, bajo el pivote
        let m = 0; for (const q of layer.points) if (q) { const d = Math.hypot(q.x * pw, q.y * ph); if (d > m) m = d; }
        sig = 'lp' + layer.points.length + '|' + w + 'x' + h;
        bounds = { x: x - m - (layer.lineWidth || 0) - 4, y: y - m - (layer.lineWidth || 0) - 4, w: 2 * (m + (layer.lineWidth || 0) + 4), h: 2 * (m + (layer.lineWidth || 0) + 4) };
      }
    } else return null;
    return { bounds, cache: { key: layer, group: _rGrpOf(panel), sig, src, alpha: a, x, y, rot, neutral: one ? _rNeutral(layer, j) : undefined } };
  };
  // Pinta la capa j con su desenfoque df (0-100): CxDefocus.run con la caché del plan. Dentro de CxDefocus.warm() no pinta, solo prepara la caché.
  const _rRun = (ctx, layer, j, df) => {
    const pl = _rDfPlan(layer, j);
    // forma y línea llevan varios trazos (relleno + contorno): se desenfoca el conjunto UNA vez (igual que en el editor)
    // v42.57: cull = «solo lo que se ve» (js/defocus.js): una capa cuyo desenfoque cae fuera de la hoja no se desenfoca ni se pinta, y el filtro
    // «en vivo» se recorta a su caja ∩ hoja. Dentro de CxDefocus.warm() no tiene efecto (el precalentado prepara la caché sin mirar dónde está hoy).
    return CxDefocus.run(ctx, df, c => _rPaintLayer(c, layer, j), { union: layer.type === 'shape' || layer.type === 'line', blend: layer._blendMode || null, bounds: pl && pl.bounds, cache: pl && pl.cache, cull: !!pl });
  };
  return { paint: _rPaintLayer, plan: _rDfPlan, run: _rRun };
}

// ── RENDER PRINCIPAL ──────────────────────────────────────────
function _render() {
  const panel = RS.panels[RS.idx];
  if (!panel || !RS.ctx) return;
  if (!_pageNavSuppressUpdate) RS._cur = RS.idx; // v42.43: hoja que de verdad se está viendo (los redibujados de fondo cambian RS.idx un momento; ver _rPanelK)
  _roOnSheet(); // v42.09: acceso a una hoja → comprobar su orientación frente a la de la pantalla (giro nativo, solo teléfono)
  _plSlideFitCtx(RS.ctx, RS.idx); // v41.68: lienzo de slide encogido (hoja lejana, modo scroll) → recupera su tamaño

  // Mantener el contador de hoja (botón inferior izquierdo + barra, si está
  // abierta) siempre al día, sea cual sea la vía de navegación (swipe,
  // teclado, botones "ir a hoja" dentro de la obra, o la propia barra).
  _pageNavUpdate();

  // Panel de créditos — redibujar y remontar botones cada vez que se navega a él
  if (panel.isCredits) {
    _showCredits();
    return;
  }

  // Si venimos de los créditos, limpiar siempre al salir
  if (RS.isCredits) _resetCredits();

  const { pw, ph } = _panelDims(RS.idx);
  const ctx = RS.ctx;

  // v41.52 (carga progresiva): hoja que aún no está lista → página en blanco con «Cargando hoja N…»
  // (o el aviso de error si ha fallado y reintenta). Se pinta sola al quedar lista — ver _plOnReady.
  if (panel._st && panel._st !== 'ready') { _plDrawPlaceholder(ctx, pw, ph, panel); return; }

  // v42.43: lienzo HD (más grande que la hoja): la base de coordenadas son píxeles de hoja (ver «TINTA HD CON DEFINICIÓN»)
  if (ctx.canvas.width > pw || ctx.canvas.height > ph) ctx.setTransform(ctx.canvas.width / pw, 0, 0, ctx.canvas.height / ph, 0, 0);
  ctx.clearRect(0, 0, pw, ph);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, pw, ph);
  // Dibujar capas en orden: image/draw/stroke primero, bubble/text al final (via _drawTexts)
  const layers    = panel.layers    || [];

  // v42.56 — el pintado de cada capa y el plan de su caché de desenfoque están ahora en _rLayerKit (los usa también el precalentado)
  const kit = _rLayerKit(panel, pw, ph);
  layers.forEach((layer, j) => {
    const _df = layer.hidden ? 0 : _rDf(layer);
    if (_df > 0 && layer.type !== 'bubble' && layer.type !== 'text') {
      // forma y línea llevan varios trazos (relleno + contorno): se desenfoca el conjunto UNA vez (igual que en el editor)
      kit.run(ctx, layer, j, _df);
    } else {
      kit.paint(ctx, layer, j);
    }
  });

  _drawTexts(ctx, panel, pw, ph, panel.layerImgs || []);
  _updateCounter();
}

// ── TEXTOS / BOCADILLOS ───────────────────────────────────────
// Asocia cada panel_text con su capa (solo layers bubble/text que tienen texto: panel_texts filtra los que no) y con su layerImg. Estaba
// al principio de _drawTexts; v42.56: aparte para que el precalentado del desenfoque (_plWarmBlur) lo haga antes del primer dibujado.
function _bindTexts(panel, layerImgs) {
  const texts = panel.texts || [];
  if (!texts.length) return;
  const layers = panel.layers || [];
  const allLayerImgs = layerImgs || panel.layerImgs || [];
  // Solo capas bubble/text que tienen texto (sincronizado con panel_texts que filtra sin texto)
  const bubbleLayersWithText2 = [];
  const bubbleLayerGlobalIdx2 = [];
  layers.forEach((l, gi) => {
    if ((l.type==='bubble'||l.type==='text') && l._hasText !== false && !l.hidden) {
      bubbleLayersWithText2.push(l);
      bubbleLayerGlobalIdx2.push(gi);
    }
  });
  texts.forEach((t, i) => {
    t._bubbleLayerImg = (bubbleLayerGlobalIdx2[i] !== undefined) ? allLayerImgs[bubbleLayerGlobalIdx2[i]] : null;
    t._bubbleLayer    = bubbleLayersWithText2[i] || null;
  });
}
function _drawTexts(ctx, panel, pw, ph, layerImgs) {
  const texts = panel.texts || [];
  if (!texts.length) return;
  _bindTexts(panel, layerImgs);   // asocia cada panel_text con su capa y su layerImg
  const grp = _rGrpOf(panel);     // v42.56: grupo de la caché de desenfoques

  // Hoja de texto paginada (Editor de textos): el resumen de panel_texts no lleva
  // richLines (serían filas enormes en una tabla pensada para ser ligera) — para
  // esas capas se dibuja la capa completa (panel_layers), que sí las tiene.
  const _pick = t => (t._bubbleLayer && Array.isArray(t._bubbleLayer.richLines) && t._bubbleLayer.richLines.length)
    ? t._bubbleLayer : t;

  const isSeq = (panel.text_mode || 'sequential') === 'sequential';
  if (!isSeq) {
    texts.forEach(t => _drawBubble(ctx, _pick(t), pw, ph, 1, grp));
    return;
  }
  // Modo sequential — replica exacta del visor interno del editor (edUpdateViewer):
  // - type 'text' (cajas): siempre al 100% cuando reveladas, permanecen visibles
  // - type 'bubble': el actual al 100%, el anterior con fade-out, los más viejos desaparecen
  const toShow = texts.slice(0, RS.textStep);
  toShow.forEach((t, vi) => {
    if (t.type === 'text') {
      _drawBubble(ctx, _pick(t), pw, ph, 1, grp);
    } else {
      const isCurrent  = vi === toShow.length - 1;
      const isPrevious = vi === toShow.length - 2;
      if (isCurrent) {
        _drawBubble(ctx, t, pw, ph, 1, grp);
      } else if (isPrevious && RS.fadeAlpha > 0) {
        _drawBubble(ctx, t, pw, ph, RS.fadeAlpha, grp);
      }
      // Bocadillos más antiguos: ya desaparecieron
    }
  });
}

// v42.51 — el desenfoque del bocadillo / texto / hoja de texto está en su capa de panel_layers (t._bubbleLayer; con hoja de texto, t ya es la capa).
// Forma + texto + cola se desenfocan JUNTOS, de una vez (union), como en el editor.
function _drawBubble(ctx, t, pw, ph, alpha, grp) {
  const _df = _rDf(t && (t._bubbleLayer || t));
  if (_df > 0) {
    const cache = _bubbleDfCache(t, pw, ph, alpha, grp, false);
    // v42.57 — «solo lo que se ve»: con la caja del objeto, CxDefocus solo prepara esa zona (no la hoja entera) y no hace nada si queda fuera de la hoja
    const bounds = _rBubbleBounds(t, pw, ph), opt = { union: true };
    if (bounds) { opt.bounds = bounds; opt.cull = true; }
    if (cache) opt.cache = cache;
    return CxDefocus.run(ctx, _df, c => _drawBubbleImpl(c, t, pw, ph, alpha), opt);
  }
  return _drawBubbleImpl(ctx, t, pw, ph, alpha);
}
// v42.57 — caja (px de hoja) que ocupa COMO MUCHO un bocadillo / texto: forma, cola, contorno y texto, con margen de sobra (mismo criterio que
// _edDfBounds del editor: ×1,15 + 24 px). Es un cuadrado centrado en el objeto, así que no depende del giro. Con ella CxDefocus solo prepara esa
// zona (antes: la hoja entera, 360×780 —o 1080×2340 en una hoja HD— por cada bocadillo que se movía) y no hace nada cuando queda fuera de la
// hoja. undefined = no se sabe acotar (viñeta «thought» antigua sin bitmap, hoja de texto maquetada, datos raros) o ?dfcull=0 → como en la
// v42.56. Función pura de (t, pw, ph): el dibujo y el precalentado obtienen la MISMA caja (la caché no la lleva en la firma).
// Sigue a _drawBubbleImpl rama por rama (bitmap de la capa · bitmap propio · vectorial): si cambia uno, cambia el otro.
let _rMeasureCtx = null;
function _rBubbleBounds(t, pw, ph) {
  try {
    if (!t || !(window.CxDefocus && CxDefocus.cullOn && CxDefocus.cullOn())) return undefined;
    const bl = t._bubbleLayer;
    let cx, cy, w, h, R, fs, fam, bold, ital, txt, textOn = true, bw = 0;
    if (t._bubbleLayerImg && bl && bl.renderDataUrl) {                       // bitmap de la forma de la capa + texto encima
      cx = (t._pathCurX != null ? t._pathCurX : (bl.x || 0.5)) * pw; cy = (t._pathCurY != null ? t._pathCurY : (bl.y || 0.5)) * ph;
      w = bl._renderW !== undefined ? bl._renderW * pw : (bl.width || 0.3) * pw;
      h = bl._renderH !== undefined ? bl._renderH * ph : (bl.height || 0.15) * ph;
      const pad = bl._renderPad || 0;
      R = Math.hypot(w / 2 + pad, h / 2 + pad);
      textOn = bl.style !== 'explosion';
      fs = Math.max(10, t.font_size || t.fontSize || bl.fontSize || 30);
      fam = t.font_family || t.fontFamily || bl.fontFamily || 'Patrick Hand';
      bold = !!(t.font_bold || t.fontBold || bl.fontBold); ital = !!(t.font_italic || t.fontItalic || bl.fontItalic);
      txt = t.text || bl.text || '';
    } else {
      const fromLayers = t.width !== undefined || t.height !== undefined;
      if (t.renderDataUrl && t._renderImg) {                                  // bitmap propio (thought / explosión) + texto encima
        if (fromLayers && t.width !== undefined) {
          cx = (t._pathCurX != null ? t._pathCurX : t.x) * pw; cy = (t._pathCurY != null ? t._pathCurY : t.y) * ph;
          w = t.width * pw; h = t.height * ph;
        } else {
          const rw = (t.w || 30) / 100, rh = (t.h || 15) / 100;
          cx = (t.x / 100 + rw / 2) * pw; cy = (t.y / 100 + rh / 2) * ph; w = rw * pw; h = rh * ph;
        }
        R = Math.hypot(w / 2, h / 2);
        fs = Math.max(10, t.font_size || t.fontSize || 30);
        fam = t.font_family || t.fontFamily || 'Patrick Hand';
        bold = !!(t.font_bold || t.fontBold); ital = !!(t.font_italic || t.fontItalic);
        txt = t.text || '';
      } else {                                                                // vectorial: elipse / caja de texto / explosión + cola
        const style = t.style || 'conventional', type = t.type || 'bubble';
        if (style === 'thought') return undefined;                            // nube antigua sin bitmap: sus burbujas de cola miden cientos de px
        if (type === 'text' && ((t._bubbleLayer && Array.isArray(t._bubbleLayer.richLines) && t._bubbleLayer.richLines.length) || (Array.isArray(t.richLines) && t.richLines.length))) return undefined;   // hoja de texto: marco = página
        const rawW = fromLayers ? (t.width || 0.3) : ((t.w || 30) / 100), rawH = fromLayers ? (t.height || 0.15) : ((t.h || 15) / 100);
        const curX = fromLayers && t._pathCurX != null ? t._pathCurX : t.x, curY = fromLayers && t._pathCurY != null ? t._pathCurY : t.y;
        const rawX = fromLayers ? (curX - rawW / 2) : (t.x / 100), rawY = fromLayers ? (curY - rawH / 2) : (t.y / 100);
        w = rawW * pw; h = rawH * ph; cx = rawX * pw + w / 2; cy = rawY * ph + h / 2;
        R = style === 'explosion' ? 0.7 * Math.max(w, h) : Math.hypot(w, h) / 2;     // la explosión llega a 1,3 × el semieje mayor
        const bwv = t.border !== undefined && t.border !== null ? t.border : (t.borderWidth !== undefined ? t.borderWidth : 2);
        bw = Math.max(0, +bwv || 0);
        const parse = v => { if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return null; } } return v; };
        const starts = parse(t.tailStarts || t.tail_starts), ends = parse(t.tailEnds || t.tail_ends);
        if (type === 'bubble' && style === 'radio') {
          const te = (ends && ends[0]) || { x: 0, y: 0.5 };
          R = Math.max(R, Math.hypot((te.x || 0) * w, (te.y || 0) * h) + 26);   // ondas de radio: círculos de hasta 25 px en el extremo
        } else if (type === 'bubble' && (t.hasTail ?? t.has_tail ?? true)) {
          const vc = Math.min(64, +(t.voiceCount ?? t.voice_count ?? 1) || 1), ss = starts || [{ x: -0.4, y: 0.4 }], ee = ends || [{ x: -0.4, y: 0.6 }];
          for (let v = 0; v < vc; v++) {
            const ts = ss[v] || ss[0], te = ee[v] || ee[0];
            if (!ts || !te) return undefined;
            R = Math.max(R, Math.hypot((ts.x || 0) * w, (ts.y || 0) * h) + 6, Math.hypot((te.x || 0) * w, (te.y || 0) * h) + 6);
          }
        }
        fs = Math.max(10, Math.round(t.font_size || t.fontSize || 30));
        fam = t.font_family || t.fontFamily || 'Patrick Hand';
        bold = !!(t.font_bold ?? t.fontBold ?? false); ital = !!(t.font_italic ?? t.fontItalic ?? false);
        txt = t.text || '';
      }
    }
    if (textOn) {                                                             // el texto puede salirse de la caja (solo se divide por saltos de línea)
      const lines = _getLines(txt);
      if (!_rMeasureCtx) _rMeasureCtx = document.createElement('canvas').getContext('2d');
      const m = _rMeasureCtx;
      m.font = (ital ? 'italic ' : '') + (bold ? 'bold ' : '') + fs + 'px ' + fam;
      if (String(m.font).indexOf(fs + 'px') < 0) return undefined;           // fuente no válida: no se sabe medir
      let mw = 0; for (const ln of lines) mw = Math.max(mw, m.measureText(ln).width);
      R = Math.max(R, Math.hypot(mw / 2, lines.length * fs * 0.6) * 1.2 + 4);
    }
    if (!(R >= 0) || !isFinite(cx + cy + R)) return undefined;
    R = (R + 2 * bw + 24) * 1.15;
    return { x: cx - R, y: cy - R, w: 2 * R, h: 2 * R };
  } catch (e) { return undefined; }
}
// v42.55 — caché de desenfoques (js/defocus.js): solo bocadillos/textos QUE NO SE MUEVEN (sin trayectoria), sin hoja de texto maquetada
// (richLines) y con su fuente YA cargada: las fuentes web se cargan la primera vez que se usan, y un bitmap guardado con la fuente de
// sustitución quedaría así para siempre (document.fonts.check es falso mientras la cara está «unloaded/loading»; sin fuente declarada es verdadero).
// Sin límites no es rígida: cualquier cambio rehace. Devuelve el descriptor de la caché o null (no se guarda). v42.56: lo comparten el dibujado
// y el precalentado (warm = true: aún no se ha movido nada —_pathCurX sin poner—, así que una capa con trayectoria se reconoce por su _motionPath).
function _bubbleDfCache(t, pw, ph, alpha, grp, warm) {
  const L = t._bubbleLayer || t;
  const mv = t._pathCurX != null || t._pathCurY != null || L._pathCurX != null || L._pathCurY != null || _layerPathRotDeg(t) || _layerPathRotDeg(L) ||
             (warm && ((L._motionPath && L._motionPath.length >= 2) || (t._motionPath && t._motionPath.length >= 2)));
  const rich = (L.richLines && L.richLines.length) || (t.richLines && t.richLines.length);
  if (mv || rich) return null;
  let fontsOk = false;
  try {
    // familias que puede usar _drawBubbleImpl: la del propio texto (o 'Patrick Hand') y la de su capa (bitmap + texto encima); en negrita/cursiva si toca
    const bold = !!(t.font_bold ?? t.fontBold ?? L.fontBold), ital = !!(t.font_italic ?? t.fontItalic ?? L.fontItalic), pre = (ital ? 'italic ' : '') + (bold ? 'bold ' : '') + '20px ';
    fontsOk = !document.fonts || (document.fonts.check(pre + (t.font_family || t.fontFamily || 'Patrick Hand')) && (!L.fontFamily || document.fonts.check(pre + L.fontFamily)));
  } catch (_) { fontsOk = false; }
  if (!fontsOk) return null;
  const im = t._bubbleLayerImg || t._renderImg || null;
  return { key: t, group: grp || null, sig: 'b' + (im ? (im.naturalWidth === undefined || (im.complete && im.naturalWidth > 0) ? 1 : 0) : 'x') + '|' + pw + 'x' + ph,
           src: im, alpha: alpha, rigid: false };
}
function _drawBubbleImpl(ctx, t, pw, ph, alpha) {
  // Si tiene bitmap prerenderizado: dibujar forma + texto juntos (respeta sequential)
  if (t._bubbleLayerImg && t._bubbleLayer && t._bubbleLayer.renderDataUrl) {
    const bl = t._bubbleLayer;
    const _bl1CurX = t._pathCurX != null ? t._pathCurX : (bl.x || 0.5);
    const _bl1CurY = t._pathCurY != null ? t._pathCurY : (bl.y || 0.5);
    const x = _bl1CurX * pw, y = _bl1CurY * ph;
    const _rw = bl._renderW !== undefined ? bl._renderW * pw : (bl.width || 0.3) * pw;
    const _rh = bl._renderH !== undefined ? bl._renderH * ph : (bl.height || 0.15) * ph;
    const _pad = bl._renderPad || 0;
    const rot = bl.rotation || 0;
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot * Math.PI / 180);
    // Dibujar bitmap de la forma
    ctx.drawImage(t._bubbleLayerImg, -_rw/2-_pad, -_rh/2-_pad, _rw+_pad*2, _rh+_pad*2);
    // Superponer texto (thought: texto separado; explosion: texto ya en bitmap)
    if (bl.style !== 'explosion') {
      const fs = Math.max(10, t.font_size||t.fontSize||bl.fontSize||30);
      ctx.font=(t.font_italic||t.fontItalic||bl.fontItalic?'italic ':'')+(t.font_bold||t.fontBold||bl.fontBold?'bold ':'')+fs+'px '+(t.font_family||t.fontFamily||bl.fontFamily||'Patrick Hand');
      ctx.fillStyle=t.color||bl.color||'#000'; ctx.textAlign='center'; ctx.textBaseline='middle';
      const _lines=_getLines(t.text||bl.text||''); const _lh=fs*1.2; const _th=_lines.length*_lh;
      _lines.forEach((l,i)=>ctx.fillText(l,0,-_th/2+_lh/2+i*_lh));
    }
    ctx.restore();
    return;
  }
  // Si tiene bitmap prerenderizado (thought/explosion), usarlo directamente
  if (t.renderDataUrl && t._renderImg) {
    const _fromLayers = t.width !== undefined;
    const _rtCurX = _fromLayers && t._pathCurX != null ? t._pathCurX : t.x;
    const _rtCurY = _fromLayers && t._pathCurY != null ? t._pathCurY : t.y;
    const _rx = _fromLayers ? (_rtCurX - t.width/2) : (t.x/100);
    const _ry = _fromLayers ? (_rtCurY - t.height/2) : (t.y/100);
    const _rw = _fromLayers ? t.width : ((t.w||30)/100);
    const _rh = _fromLayers ? t.height : ((t.h||15)/100);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (t.rotation) { ctx.translate((_rx+_rw/2)*pw,(_ry+_rh/2)*ph); ctx.rotate(t.rotation*Math.PI/180); ctx.drawImage(t._renderImg,-_rw*pw/2,-_rh*ph/2,_rw*pw,_rh*ph); }
    else ctx.drawImage(t._renderImg,_rx*pw,_ry*ph,_rw*pw,_rh*ph);
    ctx.restore();
    // Aún dibujar el texto encima
    const _cx = _fromLayers ? _rtCurX*pw : (_rx+_rw/2)*pw;
    const _cy = _fromLayers ? _rtCurY*ph : (_ry+_rh/2)*ph;
    const fs = Math.max(10, t.font_size||t.fontSize||30);
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.translate(_cx,_cy);
    if (t.rotation) ctx.rotate(t.rotation*Math.PI/180);
    ctx.font=(t.font_italic||t.fontItalic?'italic ':'')+(t.font_bold||t.fontBold?'bold ':'')+fs+'px '+(t.font_family||t.fontFamily||'Patrick Hand');
    ctx.fillStyle=t.color||'#000'; ctx.textAlign='center'; ctx.textBaseline='middle';
    const _lines=_getLines(t.text||''); const _lh=fs*1.2; const _th=_lines.length*_lh;
    _lines.forEach((l,i)=>ctx.fillText(l,0,-_th/2+_lh/2+i*_lh));
    ctx.restore();
    return;
  }
  // Detectar formato de coordenadas:
  // panel_texts: x,y,w,h en % (0-100) con campos w,h
  // panel_layers: x,y en 0-1 (centro), width,height en 0-1
  const _fromLayers = t.width !== undefined || t.height !== undefined;
  const _tCurX = _fromLayers && t._pathCurX != null ? t._pathCurX : t.x;
  const _tCurY = _fromLayers && t._pathCurY != null ? t._pathCurY : t.y;
  const _rawX = _fromLayers ? (_tCurX - (t.width  || 0.3) / 2) : (t.x / 100);
  const _rawY = _fromLayers ? (_tCurY - (t.height || 0.15)/ 2) : (t.y / 100);
  const _rawW = _fromLayers ? (t.width  || 0.3)              : ((t.w  || 30) / 100);
  const _rawH = _fromLayers ? (t.height || 0.15)             : ((t.h  || 15) / 100);
  const x = _rawX * pw;
  const y = _rawY * ph;
  const w = _rawW * pw;
  const h = _rawH * ph;
  // scale = 1: canvas lógico idéntico al editor, sin conversión
  const scale = 1;
  // Normalizar campos: panel_texts usa snake_case; panel_layers usa camelCase del editor
  const fontSize_  = t.font_size   || t.fontSize   || 30;
  const fontFamily_= t.font_family || t.fontFamily  || 'Patrick Hand';
  const fontBold_  = t.font_bold   ?? t.fontBold   ?? false;
  const fontItalic_= t.font_italic ?? t.fontItalic ?? false;
  const bgColor_   = t.bg          || t.backgroundColor || '#ffffff';
  const bgOpacity_ = t.bg_opacity  ?? t.bgOpacity ?? 1;
  const borderW_   = t.border !== undefined && t.border !== null ? t.border
                   : t.borderWidth !== undefined ? t.borderWidth : 2;
  const borderC_   = t.border_color || t.borderColor || '#000000';
  const textColor_ = t.color || '#000000';
  const fs = Math.max(10, Math.round(fontSize_ * scale));
  const bg     = bgColor_;
  const border = borderC_;
  const bw     = borderW_ * scale;
  const style  = t.style || 'conventional';
  const type   = t.type  || 'bubble';
  // Hoja de texto paginada: panel_texts no tiene richLines (columnas fijas),
  // así que se resuelve desde la capa de panel_layers ya asociada por _drawTexts.
  const richSource = (t._bubbleLayer && Array.isArray(t._bubbleLayer.richLines) && t._bubbleLayer.richLines.length)
    ? t._bubbleLayer
    : (Array.isArray(t.richLines) && t.richLines.length ? t : null);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const isSingle = (t.text||'').trim().length===1 && /[a-zA-Z0-9]/.test((t.text||'').trim());
  // Normalizar cola: panel_texts usa snake_case + JSON string; panel_layers usa camelCase + array
  let tailStarts = t.tailStarts || t.tail_starts;
  let tailEnds   = t.tailEnds   || t.tail_ends;
  if (typeof tailStarts === 'string') { try { tailStarts = JSON.parse(tailStarts); } catch(e) { tailStarts = null; } }
  if (typeof tailEnds   === 'string') { try { tailEnds   = JSON.parse(tailEnds);   } catch(e) { tailEnds   = null; } }
  const hasTail    = t.hasTail    ?? t.has_tail    ?? true;
  const voiceCount = t.voiceCount ?? t.voice_count ?? 1;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  const _txtPathRot = (type === 'text') ? _layerPathRotDeg(t) : 0;
  if (t.rotation || _txtPathRot) ctx.rotate(((t.rotation||0) + _txtPathRot) * Math.PI / 180);
  // Helper: aplica bgOpacity_ solo al fill del fondo
  const _bgFill = (fn) => {
    const _prev = ctx.globalAlpha;
    ctx.globalAlpha = _prev * bgOpacity_;
    fn();
    ctx.globalAlpha = _prev;
  };

  if (style === 'thought') {
    // Nube de pensamiento: 4 círculos solapados
    const circles = [{x:0,y:-h/4,r:w/3},{x:w/4,y:0,r:w/3},{x:-w/4,y:0,r:w/3},{x:0,y:h/4,r:w/3}];
    ctx.fillStyle = bg; ctx.strokeStyle = border; ctx.lineWidth = bw;
    circles.forEach(c => {
      ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI*2);
      _bgFill(()=>ctx.fill()); ctx.stroke();
    });
    function ci(c1, c2) {
      const dx=c2.x-c1.x, dy=c2.y-c1.y, d=Math.hypot(dx,dy);
      if (d>c1.r+c2.r||d<Math.abs(c1.r-c2.r)||d===0) return [];
      const a=(c1.r*c1.r-c2.r*c2.r+d*d)/(2*d), h2=c1.r*c1.r-a*a;
      if (h2<0) return []; const hh=Math.sqrt(h2), x0=c1.x+a*dx/d, y0=c1.y+a*dy/d;
      const rx=-dy*(hh/d), ry=dx*(hh/d);
      return [{x:x0+rx,y:y0+ry},{x:x0-rx,y:y0-ry}];
    }
    let maxDist = 0;
    [[0,1],[0,2],[1,3],[2,3],[0,3],[1,2]].forEach(([a,b]) => {
      ci(circles[a],circles[b]).forEach(p => { maxDist = Math.max(maxDist, Math.hypot(p.x,p.y)); });
    });
    if (maxDist === 0) maxDist = Math.min(w,h)*0.4;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0,0,maxDist,0,Math.PI*2); ctx.fill();
    // Cola de pensamiento: burbujas pequeñas — tamaño histórico fijo (ver
    // ED_TAIL_LEGACY_REF arriba), independiente del ancho actual del workspace.
    const canvasSize = ED_TAIL_LEGACY_REF * scale;
    const thoughtTailEnd = (tailEnds && tailEnds[0]) || {x:-0.4, y:0.6};
    [0.09,0.055,0.03].forEach((r, i) => {
      const f = 1 - i * 0.3;
      const tx = thoughtTailEnd.x * w * f, ty = thoughtTailEnd.y * h * f;
      ctx.beginPath(); ctx.arc(tx, ty, r * canvasSize, 0, Math.PI*2);
      ctx.fillStyle = bg; _bgFill(()=>ctx.fill());
      ctx.strokeStyle = border; ctx.lineWidth = bw; ctx.stroke();
    });
    // Texto centrado
    ctx.font = (fontItalic_ ? 'italic ' : '') + (fontBold_ ? 'bold ' : '') + fs + 'px ' + fontFamily_;
    ctx.fillStyle = textColor_;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const linesT = _getLines(t.text || '');
    const lhT = fs * 1.2, totalHT = linesT.length * lhT;
    linesT.forEach((line, i) => ctx.fillText(line, 0, -totalHT/2 + lhT/2 + i*lhT));
    ctx.restore();
    return;
  }

  if (style === 'explosion') {
    const pts = 12, step = (2*Math.PI)/pts;
    ctx.beginPath();
    for (let i = 0; i < pts; i++) {
      const angle = i * step;
      const rr = (0.8+0.3*Math.sin(i*1.5)+0.2*Math.cos(i*2.3)) * (isSingle ? Math.min(w,h)/2 : (i%2===0?w/2:h/2));
      i===0 ? ctx.moveTo(Math.cos(angle)*rr, Math.sin(angle)*rr) : ctx.lineTo(Math.cos(angle)*rr, Math.sin(angle)*rr);
    }
    ctx.closePath();
  } else if (type === 'text') {
    // Caja de texto: rectángulo con esquinas ligeramente redondeadas.
    // Flujo de texto paginado CON marco: SIEMPRE cubre la página real,
    // retranqueado frameMarginPx de su borde — NUNCA los límites de la
    // propia caja, aunque esta se haya redimensionado a mano y no llegue
    // hasta el final de la página (mismo criterio y misma razón que
    // editor.js, TextLayer.draw() — ver ese comentario para el porqué
    // completo). _tCurX/_tCurY ya son el centro de ESTA capa como fracción
    // de la página; pw/ph son el tamaño real de la página en esta función
    // (sin margen de área de trabajo aquí, a diferencia del editor).
    // Escalado igual que bw (=borderW_*scale) por ser la misma clase de valor.
    const _fm = (richSource && bw > 0) ? (t.frameMarginPx ?? 10) * scale : 0;
    let _fL, _fR, _fT, _fB;
    if(_fm > 0){
      const _offX = pw*(0.5-_tCurX), _offY = ph*(0.5-_tCurY);
      _fL = _offX-pw/2+_fm; _fR = _offX+pw/2-_fm; _fT = _offY-ph/2+_fm; _fB = _offY+ph/2-_fm;
    } else {
      _fL = -w/2; _fR = w/2; _fT = -h/2; _fB = h/2;
    }
    const rr = Math.min(6 * scale, (_fR-_fL)/2, (_fB-_fT)/2);
    ctx.beginPath();
    ctx.moveTo(_fL+rr, _fT);
    ctx.lineTo( _fR-rr, _fT); ctx.arcTo( _fR,_fT,  _fR,_fT+rr, rr);
    ctx.lineTo( _fR,    _fB-rr); ctx.arcTo( _fR, _fB,  _fR-rr, _fB, rr);
    ctx.lineTo(_fL+rr, _fB); ctx.arcTo(_fL,  _fB, _fL, _fB-rr, rr);
    ctx.lineTo(_fL,   _fT+rr); ctx.arcTo(_fL,_fT, _fL+rr,_fT, rr);
    ctx.closePath();
  } else if (isSingle) {
    ctx.beginPath(); ctx.arc(0, 0, Math.min(w,h)/2, 0, Math.PI*2);
  } else {
    // Elipse — igual que el editor
    ctx.beginPath(); ctx.ellipse(0, 0, w/2, h/2, 0, 0, Math.PI*2);
  }

  ctx.fillStyle = bg; _bgFill(()=>ctx.fill());
  if (bw > 0) {
    ctx.strokeStyle = border; ctx.lineWidth = bw;
    if (style === 'lowvoice') ctx.setLineDash([5*scale, 3*scale]); else ctx.setLineDash([]);
    ctx.stroke(); ctx.setLineDash([]);
  }

  // Cola (solo bocadillos, no cajas de texto)
  if (type === 'bubble' && hasTail && style !== 'radio') {
    const vc = voiceCount;
    const starts = tailStarts || [{x:-0.4, y:0.4}];
    const ends   = tailEnds   || [{x:-0.4, y:0.6}];
    for (let v = 0; v < vc; v++) {
      const ts = starts[v] || starts[0];
      const te = ends[v]   || ends[0];
      _drawTail(ctx, ts, te, w, h, bg, border, bw, scale, bgOpacity_);
    }
  } else if (type === 'bubble' && style === 'radio') {
    const te = (tailEnds && tailEnds[0]) || {x:0, y:0.5};
    const ex = te.x * w, ey = te.y * h;
    ctx.save(); ctx.strokeStyle = border; ctx.lineWidth = 1 * scale;
    for (let r = 5*scale; r < 25*scale; r += 5*scale) { ctx.beginPath(); ctx.arc(ex, ey, r, 0, Math.PI*2); ctx.stroke(); }
    ctx.restore();
  }

  // Hoja de texto paginada (Editor de textos): formato enriquecido ya maquetado.
  // Coordenadas (line.y, run.x) son absolutas dentro de la página lógica
  // (0,0 = esquina superior izquierda) — mismo criterio que editor.js.
  if (type === 'text' && richSource) {
    _drawRichTextLines(ctx, richSource, w, h, textColor_);
    ctx.restore();
    return;
  }

  // Texto centrado
  ctx.font = (fontItalic_ ? 'italic ' : '') + (fontBold_ ? 'bold ' : '') + fs + 'px ' + fontFamily_;
  // Comparar contra el placeholder en AMBOS idiomas: lo puso el editor de
  // quien creó la obra, en el idioma de SU dispositivo en aquel momento —
  // no necesariamente el mismo idioma en el que se está leyendo ahora aquí.
  const isPlaceholder = (t.text||'') === TRANSLATIONS.es.ed_writeHerePlaceholder
                      || (t.text||'') === TRANSLATIONS.en.ed_writeHerePlaceholder;
  ctx.fillStyle = isPlaceholder ? '#999999' : textColor_;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const lines = _getLines(t.text || '');
  const lh = fs * 1.2, totalH = lines.length * lh;
  lines.forEach((line, i) => ctx.fillText(line, 0, -totalH/2 + lh/2 + i*lh));

  ctx.restore();
}

// Fuente para una línea/fragmento de texto enriquecido — misma lógica que
// TextLayer._richFontStr() en editor.js.
function _richFontStr(fontSize, bold, italic, mono, richFontFamily) {
  const fam = mono ? 'monospace' : (richFontFamily || 'Lora');
  const _fam = fam.includes(' ') ? '"' + fam + '"' : fam;
  return (italic ? 'italic ' : '') + (bold ? 'bold ' : '') + fontSize + 'px ' + _fam;
}
// Dibuja las líneas ya maquetadas/paginadas por _tdLayoutPages (js/editor-textdoc.js),
// serializadas en t.richLines — implementación paralela a TextLayer._drawRichLines().
function _drawRichTextLines(ctx, t, w, h, textColor_) {
  ctx.save();
  ctx.translate(-w/2, -h/2);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const _col = textColor_ || '#000000';
  const _quoteCol = '#4A4540'; // --gray-700 — mismo tono atenuado que .td-editor blockquote
  const _fam = t.richFontFamily;
  (t.richLines || []).forEach(line => {
    // Imagen insertada en el flujo de texto (ver _tdParseBlocks/_tdLayoutPages
    // en editor-textdoc.js) — se dibuja con drawImage, no con fillText. La
    // imagen ya está precargada en _tdImgCache por _plDecode() (más
    // arriba), a diferencia de editor.js que la carga de forma perezosa —
    // aquí no hace falta redibujar al cargar porque ya está lista antes de
    // la primera pasada de render.
    if (line.kind === 'image' && line.src) {
      const ix = line.imgX !== undefined ? line.imgX : line.indent;
      if (line._animReady && line._animOc) {
        ctx.drawImage(line._animOc, ix, line.y, line.imgW, line.imgH);
        return;
      }
      const img = _tdImgCache[line.src];
      if (img && img.complete && img.naturalWidth > 0) {
        // line.imgX ya viene calculada por _tdLayoutPages (editor-textdoc.js),
        // igual que con la x de cada run de texto — mismo criterio que
        // TextLayer._drawRichLines() en editor.js (bug ya corregido ahí de
        // alineación a la izquierda).
        ctx.drawImage(img, ix, line.y, line.imgW, line.imgH);
      }
      return;
    }
    const _lineCol = line.kind === 'quote' ? _quoteCol : _col;
    if (line.kind === 'quote') {
      ctx.save();
      ctx.strokeStyle = _lineCol; ctx.globalAlpha = ctx.globalAlpha * 0.32;
      ctx.lineWidth = Math.max(2, line.fontSize * 0.08);
      ctx.beginPath();
      ctx.moveTo(line.indent - 10, line.y - line.fontSize * 0.85);
      ctx.lineTo(line.indent - 10, line.y + line.fontSize * 0.28);
      ctx.stroke();
      ctx.restore();
    }
    if (line.marker) {
      ctx.font = _richFontStr(line.fontSize, false, false, false, _fam);
      ctx.fillStyle = _lineCol;
      ctx.fillText(line.marker, Math.max(0, line.indent - line.fontSize * 0.95), line.y);
    }
    (line.runs || []).forEach(r => {
      const _rfs = r.fontSize || line.fontSize;
      ctx.font = _richFontStr(_rfs, r.bold, r.italic || line.kind === 'quote', r.mono, r.fontFamily || _fam);
      ctx.fillStyle = _lineCol;
      ctx.fillText(r.text, r.x, line.y);
      if (r.strike) {
        ctx.beginPath();
        ctx.lineWidth = Math.max(1, _rfs * 0.06);
        ctx.strokeStyle = _lineCol;
        ctx.moveTo(r.x, line.y - _rfs * 0.32);
        ctx.lineTo(r.x + r.width, line.y - _rfs * 0.32);
        ctx.stroke();
      }
    });
  });
  ctx.restore();
}

// Cola — coordenadas relativas al centro del bocadillo (ctx ya tiene translate)
function _drawTail(ctx, ts, te, w, h, bg, border, bw, scale, bgOpacity) {
  const sx = ts.x * w, sy = ts.y * h;
  const ex = te.x * w, ey = te.y * h;
  const tailW = 10 * (scale||1);
  const angle = Math.atan2(ey-sy, ex-sx);
  const perp = {x:-Math.sin(angle), y:Math.cos(angle)};
  const left  = {x: sx+perp.x*tailW/2, y: sy+perp.y*tailW/2};
  const right = {x: sx-perp.x*tailW/2, y: sy-perp.y*tailW/2};
  ctx.beginPath(); ctx.moveTo(left.x,left.y); ctx.lineTo(ex,ey); ctx.lineTo(right.x,right.y);
  ctx.closePath();
  ctx.fillStyle = bg;
  const _bgo = bgOpacity ?? 1; const _pga = ctx.globalAlpha;
  ctx.globalAlpha = _pga * _bgo; ctx.fill(); ctx.globalAlpha = _pga;
  if (bw > 0) { ctx.strokeStyle = border; ctx.lineWidth = bw; ctx.stroke(); }
  // Línea de cobertura en la base del triángulo
  const extra = 1 * (scale||1);
  const extL = {x:left.x +perp.x*extra, y:left.y +perp.y*extra};
  const extR = {x:right.x-perp.x*extra, y:right.y-perp.y*extra};
  ctx.beginPath(); ctx.moveTo(extL.x,extL.y); ctx.lineTo(extR.x,extR.y);
  ctx.strokeStyle = bg; ctx.lineWidth = bw*2+2*(scale||1); ctx.lineCap='round';
  ctx.globalAlpha = _pga * _bgo; ctx.stroke(); ctx.globalAlpha = _pga;
  ctx.lineCap='butt';
}

function _getLines(text) {
  // Idéntico al editor: solo divide por saltos de línea explícitos, sin wrap automático
  return String(text || '').split('\n');
}

// ── NAVEGACIÓN ────────────────────────────────────────────────
function _initTextStep(idx) {
  const p = RS.panels[idx];
  return ((p?.text_mode || 'sequential') === 'sequential' && (p?.texts || []).length > 0) ? 1 : 0;
}

// Resetear animaciones de un panel al frame 0 para que se reproduzcan desde el inicio
// ── Temporizador de la trayectoria (_motionPathDelay, segundos) ───────────────
// Espera desde que se ACCEDE a la hoja hasta que la trayectoria empieza a
// reproducirse. Solo para objetos que NO son animación: en las animaciones manda
// el temporizador de inicio de la propia animación (_gcpStartDelay → _animStartAt),
// que la trayectoria ya sigue. Solo retrasa el PRIMER arranque tras llegar a la hoja
// (los reinicios del recorrido en modo «Reiniciar» no vuelven a esperar). Réplica de
// _edMpDelayMs/_edMpIsAnim (editor.js) — mantener sincronizadas.
function _rMpIsAnim(l) {
  if (!l) return false;
  if (l.type === 'gif') return true;
  // _pngFrames/_pngFramesKey no se publican: llegan animKey/_apngIdbKey, los datos GCP y, ya
  // descargado, _apngSrc.
  return l.type === 'image' && !!(l._gcpLayersData || l._isGcpImage || l._pngFrames || l.animKey || l._apngIdbKey || l._apngSrc || l._animFrames);
}
function _rMpDelayMs(layer, layers) {
  if (!layer || !layer._motionPath || layer._motionPath.length < 2) return 0;
  if (_rMpIsAnim(layer)) return 0;
  const sec = +layer._motionPathDelay;
  if (!(sec > 0)) return 0;
  // v43.19: el conjunto es el grupo y/o la multiselección vinculada (_mpLink); con una animación manda ella (ver _rMpAnimTimerMs)
  if (layers) { const _ix = AnimClock.mpMemberIdxs(layers, layer); if (_ix.some(i => layers[i] && layers[i] !== layer && _rMpIsAnim(layers[i]))) return 0; }
  return Math.round(sec * 1000);
}
// v43.19 — Temporizador (ms) de la trayectoria de una ANIMACIÓN (o de la líder de su conjunto): en «continuamente» / «una sola vez»
// animación y recorrido arrancan JUNTOS a la hora mayor de este y el de inicio de la animación (réplica de _edMpAnimTimerMs, editor.js).
function _rMpAnimTimerMs(layer) {
  if (!layer || !layer._motionPath || layer._motionPath.length < 2) return 0;
  const sec = +layer._motionPathDelay;
  return sec > 0 ? Math.round(sec * 1000) : 0;
}

function _resetPanelAnims(idx) {
  const panel = RS.panels[idx];
  if (!panel) return;
  // v41.68: el reloj se detiene si lo visible no anima nada — aquí se reanuda (si la hoja a la que se llega o, en modo scroll,
  // alguna de sus contiguas, que asoman al deslizar, tiene animaciones).
  if (_plVisibleAnimated(idx)) _ensureGifLoop();
  _plActivateSeqs(panel); // v41.78: las animaciones nativas de la hoja a la que se llega empiezan a decodificar por delante de la reproducción
  panel._unarmed = false;  // v43.27: la hoja queda armada (ver _rParkPanel / _rArmPanel); todo lo de abajo cuenta desde UNA misma hora (_seqNow)
  const _seqNow = Date.now();   // v43.19: instante de llegada a la hoja = origen del tiempo de «antes / después de trayectoria»
  (panel.layers || []).forEach(layer => {
    const _seqLd = layer._motionPath ? AnimClock.mpLeader(panel.layers, layer, _rMpIsAnim) : null;
    const _isSeq = !!(_seqLd && AnimClock.seqMode(_seqLd));
    if (layer._motionPath) { layer._seqT0 = _seqNow; delete layer._seqDone; }
    if (layer._gifReady) {
      layer._gifIdx      = 0;
      layer._gifLastTick = _seqNow; // iniciar tick desde ahora
      if (layer._gifOc && layer._gifFrames && layer._gifFrames.length) {
        layer._gifOc.getContext('2d').putImageData(layer._gifFrames[0].imageData, 0, 0);
      }
    }
    if (layer._animReady && layer._animFrames) {
      layer._animIdx       = 0;
      layer._animPlayCount = 0;
      layer._animStopped   = false;
      layer._animRestartAt = null;
      // v38.07 — BUG CORREGIDO (reportado por Alberto: animación programada
      // para "desaparecer al final" + temporizador de inicio — si se dejaba
      // reproducir hasta desaparecer, cambiar de hoja y volver YA NO la
      // reproducía; si se cambiaba de hoja ANTES de desaparecer, sí volvía a
      // reproducirse bien). Causa raíz: layer._animFadeOpacity (y su fundido
      // en curso, _animFadeStart/_animFadeDir) solo se limpiaban en la rama
      // "sin retardo de inicio" (el else de abajo) — con retardo configurado
      // Y sin "invisible antes de empezar" marcado (el caso de Alberto: la
      // invisibilidad es AL FINAL, no al principio), ninguna rama tocaba
      // estos campos. El fundido a opacidad 0 disparado por "Invisibilidad →
      // Al final" en el ciclo anterior (ver _readerGifTick, sección
      // _gcpInvisAtEnd) se quedaba fijo para siempre: el frame y el
      // temporizador SÍ se reiniciaban correctamente, pero el objeto seguía
      // invisible sin que nada llegara a restaurar su opacidad. Arreglo:
      // limpiar SIEMPRE aquí, antes de la rama de retardo — que, si aplica,
      // vuelve a poner opacidad 0 explícitamente para el caso "invisible
      // antes de empezar", igual que antes.
      layer._animFadeOpacity = null;
      layer._animFadeStart   = null;
      layer._animFadeDir     = null;
      // Temporizador de inicio: si _gcpStartDelay > 0, no arrancar hasta que pase el tiempo
      // v43.19: en «antes / después» el retardo de inicio (y la aparición gradual) los resuelve AnimClock.seqEval, no _animStartAt
      const _initDelay = _isSeq ? 0 : (layer._gcpStartDelay || 0) * 1000;
      if (_isSeq && (layer._gcpStartDelay || 0) > 0 && layer._gcpInvisBeforeStart) layer._animFadeOpacity = 0;
      if (_initDelay > 0) {
        layer._animLastTick = null;           // no empezar aún
        layer._animStartAt  = _seqNow + _initDelay;
        // Invisibilidad antes del inicio
        if (layer._gcpInvisBeforeStart) { layer._animFadeOpacity = 0; }
      } else {
        layer._animLastTick = _seqNow;     // iniciar tick desde ahora
        layer._animStartAt  = null;
      }
      if (layer._animOc && layer._animFrames.length) {
        AnimProc.blit(layer._animFrames[0], layer._animOc);   // v41.64: por instrucciones se pinta directo; APNG: putImageData
      }
    }
    // Trayectoria: reiniciar — si hay delay de inicio, el path espera junto a la animación
    if (layer._motionPath && layer._motionPath.length >= 2) {
      const _hasDelay = !_isSeq && (layer._gcpStartDelay || 0) > 0;
      // Temporizador de la trayectoria (objetos que no son animación): _pathStartTime queda
      // en el FUTURO (ahora + espera) y _readerGifTick mantiene el objeto en su punto de
      // salida hasta entonces. Una sola _seqNow por capa; los miembros de un grupo
      // comparten el mismo valor de espera → arrancan a la vez (salvo el redondeo de ms).
      // v43.19 — animación con temporizador de trayectoria: _pathDueAt = la hora a la que puede arrancar (si además tiene retardo de
      // inicio, _readerGifTick espera a las dos: toma la mayor); sin retardo de inicio, _pathStartTime ya queda en esa hora.
      const _dueMs = _rMpIsAnim(layer) ? _rMpAnimTimerMs(layer) : 0;
      layer._pathDueAt = _dueMs > 0 ? _seqNow + _dueMs : 0;
      layer._pathStartTime = _hasDelay ? null : _seqNow + _rMpDelayMs(layer, panel.layers) + (layer._pathDueAt ? Math.max(0, layer._pathDueAt - _seqNow) : 0);
      delete layer._pathStopped;
      delete layer._mpInvisTriggered; // permitir que "Invisibilidad → Al final" pueda dispararse de nuevo
      layer._pathCurX = layer.x || 0.5;
      layer._pathCurY = layer.y || 0.5;
      delete layer._pathCurRotDeg;
    }
  });
  _rAnimGateArm(idx); // v42.90: ¿tiene la hoja animaciones con final? Entonces no se avanza hasta que terminen
}

// ── v43.27 · Llegada a una hoja en modo desplazamiento: se arma cuando está lista y QUIETA, con una sola hora ──────────────────
// Petición de Alberto: «al cambiarse rápidamente de hojas los temporizadores deben funcionar bien, hacia delante y hacia atrás […] debe haber
// salvaguardias que impidan cargar una hoja antes de que todo esté sincronizado». Medido con Playwright (pruebas-v43-27/s3, s5):
//   · al deslizar de vuelta a una hoja ya visitada, asomaba con el estado FINAL de su visita anterior (último fotograma, objeto al final del
//     recorrido) y se reiniciaba a mitad del gesto, al cruzar la mitad de la pantalla;
//   · los temporizadores empezaban a contar al cruzar la mitad (con la hoja aún deslizándose) y una hoja que se cruzaba al pasar de largo en un
//     deslizamiento rápido también los armaba.
// Ahora: la hoja que se deja vuelve a su estado inicial («aparcada»: fotograma 0, trayectoria en su punto de salida, nada corriendo); la hoja a la que se
// llega se aparca y se ARMA (_resetPanelAnims, una sola Date.now() para todos sus temporizadores) solo cuando está lista Y el deslizamiento ha quedado quieto.
// Si antes llega otra hoja, la anterior no arranca nada (gana la última). En modo fijo no hay deslizamiento: se arma al llegar, como siempre.
const _RD_ARM_MAX_MS = 5000;   // tope de espera para armar una hoja (un dedo perdido o un scroll que no termina no la dejan parada)
function _rParkPanel(idx, textStep) {
  const panel = RS.panels[idx];
  if (!panel) return;
  const t = Date.now();
  // Lo que se VE de la hoja (fotograma, posición, opacidad): si no cambia al aparcar no hay que repintar nada.
  const sig = () => (panel.layers || []).map(l => l ? [l._gifIdx | 0, l._animIdx | 0, l._animFadeOpacity, l._pathCurX == null ? (l.x || 0.5) : l._pathCurX, l._pathCurY == null ? (l.y || 0.5) : l._pathCurY, l._pathCurRotDeg, l._pathStopped ? 1 : 0, l._mpInvisTriggered ? 1 : 0].join(',') : '').join('|');
  const before = sig();
  panel._unarmed = true;   // _readerGifTick no la anima hasta que se arme
  (panel.layers || []).forEach(layer => {
    if (!layer) return;
    if (layer._motionPath) { layer._seqT0 = t; delete layer._seqDone; }
    if (layer._gifReady) {
      layer._gifIdx = 0; layer._gifLastTick = 0;
      if (layer._gifOc && layer._gifFrames && layer._gifFrames.length) layer._gifOc.getContext('2d').putImageData(layer._gifFrames[0].imageData, 0, 0);
    }
    if (layer._animReady && layer._animFrames) {
      layer._animIdx = 0; layer._animPlayCount = 0; layer._animStopped = false; layer._animRestartAt = null;
      layer._animFadeOpacity = null; layer._animFadeStart = null; layer._animFadeDir = null;
      layer._animLastTick = null; layer._animStartAt = null;
      if ((layer._gcpStartDelay || 0) > 0 && layer._gcpInvisBeforeStart) layer._animFadeOpacity = 0;   // aspecto inicial (invisible hasta que arranque), como al armarla
      if (layer._animOc && layer._animFrames.length) AnimProc.blit(layer._animFrames[0], layer._animOc);
    }
    if (layer._motionPath && layer._motionPath.length >= 2) {
      layer._pathStartTime = null; layer._pathDueAt = 0;
      delete layer._pathStopped; delete layer._mpInvisTriggered;
      layer._pathCurX = layer.x || 0.5; layer._pathCurY = layer.y || 0.5;
      delete layer._pathCurRotDeg;
    }
  });
  // En modo desplazamiento cada hoja es SU lienzo y el reloj solo repinta lo que cambia (y no repinta las aparcadas): una hoja que se deja con
  // lo visto al final de su visita seguiría enseñándolo al asomar. Se repinta una vez, ya en su estado inicial y con el mismo paso de texto que
  // tenía (textStep; la hoja a la que se llega no lo lleva: la pinta quien llama).
  if (RS._scroll && textStep != null && panel._scrollCtx && !panel.isCredits && (!panel._st || panel._st === 'ready') && sig() !== before) _plRenderSlide(idx, textStep);
}
// ¿Ha quedado el desplazamiento quieto sobre una hoja? Ningún dedo apoyado, ≥ 80 ms sin eventos de scroll y la posición cuadrada sobre una hoja (ajuste magnético acabado).
function _rScrollSettled() {
  if (_PL.ptrDown > 0) return false;
  if (performance.now() - _PL.lastScroll < 80) return false;
  const c = document.getElementById('scrollReader');
  if (!c) return true;
  const isH = RS.navMode === 'horizontal', size = isH ? c.clientWidth : c.clientHeight;
  if (!size) return true;
  const pos = (isH ? c.scrollLeft : c.scrollTop) / size;
  return Math.abs(pos - Math.round(pos)) < 0.02;
}
// Arma la hoja idx (la actual) cuando proceda: en modo fijo, ya; en modo desplazamiento, cuando esté lista y quieta. La última llamada manda.
function _rArmPanel(idx) {
  if (!RS._scroll) { _resetPanelAnims(idx); return; }
  const panel = RS.panels[idx];
  if (!panel) return;
  panel._unarmed = true;
  const tok = RS._armTok = (RS._armTok | 0) + 1, t0 = performance.now();
  const step = () => {
    if (tok !== RS._armTok || RS.idx !== idx || RS.panels[idx] !== panel) return;   // llegó otra hoja (o esta se soltó): esta llegada ya no arranca nada
    if (panel._st && panel._st !== 'ready') return;                                  // sigue cargando: _plOnReady la arma al quedar lista
    if (performance.now() - t0 < _RD_ARM_MAX_MS && !_rScrollSettled()) { setTimeout(step, 40); return; }
    _resetPanelAnims(idx);
  };
  step();
}

// ── v42.90 · Una hoja con animaciones que TIENEN FINAL no se puede pasar hasta que terminan ─────────────────────────────────
// Petición de Alberto: «a menudo durante la lectura se pasan hojas antes de que las animaciones se hayan reproducido. Debe
// detectarse si en la hoja hay animaciones que no tengan reproducción infinita y en tales casos, que el avance no funcione hasta
// finalizada la reproducción de las animaciones».
//  · Qué cuenta como «con final»: lo que decide AnimClock.finiteRemainingMs (js/anim-clock.js, con sus pruebas): animación con
//    repeticiones finitas o «detener al final», recorrido que se detiene al final, «ejecutar una sola vez» y, en esos casos, su retardo
//    de inicio. NO bloquea: lo infinito (repetir «∞»), los GIF (se repiten sin fin en el lector), los recorridos que reinician o
//    rebobinan y lo que se reinicia solo («reiniciar tras N s»).
//  · Cuándo se calcula: al llegar a la hoja, en _resetPanelAnims — el único punto por el que pasa toda llegada (avanzar, retroceder,
//    arrastrar, botón del autor, barra de hojas, giro de pantalla, hoja que acaba de cargarse) —, justo después de reiniciar el
//    estado de cada capa. Queda RS._animGate = { idx, until } con el mismo reloj que el motor (Date.now()).
//  · Qué se bloquea: SOLO el cambio de hoja hacia ADELANTE por el avance normal: toque o clic a la derecha, deslizar, teclas, rueda y
//    barra de desplazamiento. Siguen funcionando: revelar el siguiente texto de la hoja, retroceder, los enlaces y el zoom.
//  · Qué NO se bloquea (v42.91, Alberto): ningún salto DELIBERADO. La barra de hojas (el slider), los botones «ir a hoja» del autor
//    y «Volver a leer» pasan por _navGoToPanelLocked → _rGoToPanel, que no consultan este cierre (y el listener de scroll no deshace
//    un salto marcado con _navLocked). Regla para el futuro: un control de navegación nuevo (botón, flecha…) debe saltar con
//    _navGoToPanelLocked, NO con advance()/_vsForward(), que son el avance de lectura y sí están cerrados.
//  · Seguridad: el bloqueo se levanta SOLO por tiempo (no depende de que el reloj de animaciones corra, ni de una bandera que alguien
//    olvide poner), nunca dura más de _RD_ANIM_GATE_MAX_MS, y la espera de giro de pantalla (_RO.hold) tiene su propio máximo
//    (js/orient-lock.js). Quien lea una hoja ya vista no espera más que la primera vez: cada llegada reinicia sus animaciones.
const _RD_ANIM_GATE_MAX_MS = 60000;
function _rAnimGateArm(idx) {
  const was = !!RS._animGate;
  clearTimeout(RS._animGateT); RS._animGateT = 0;
  RS._animGate = null;
  const panel = RS.panels[idx];
  if (panel && idx === RS.idx && !panel.isCredits && typeof AnimClock !== 'undefined' && AnimClock.finiteRemainingMs) {
    const now = Date.now(), d = _panelDims(idx), c = { now, pw: d.pw, ph: d.ph, layers: panel.layers };   // v43.19: layers → conjuntos con animación
    let ms = 0;
    (panel.layers || []).forEach(l => {
      if (!l || l.hidden) return;   // una capa oculta no se ve: lo suyo no se espera
      ms = Math.max(ms, AnimClock.finiteRemainingMs(l, c));
      // animaciones dentro de un flujo de texto: las mueve el mismo motor (_animTickOne) y, con su propio estado, no se reinician al llegar
      if (Array.isArray(l.richLines)) l.richLines.forEach(rl => { if (rl) ms = Math.max(ms, AnimClock.finiteRemainingMs(rl, c)); });
    });
    if (ms > 0) {
      ms = Math.min(ms, _RD_ANIM_GATE_MAX_MS);
      RS._animGate = { idx, until: now + ms };
      RS._animGateT = setTimeout(_rAnimGateRelease, ms + 30);
    }
  }
  if (was || RS._animGate) _rAnimGateRefreshUI();
}
// El temporizador salta ~30 ms después del final: se levanta el bloqueo y se actualiza lo que dependía de él.
function _rAnimGateRelease() {
  RS._animGateT = 0;
  const g = RS._animGate;
  if (!g) return;
  const left = g.until - Date.now();
  if (left > 0) { RS._animGateT = setTimeout(_rAnimGateRelease, left + 20); return; }   // saltó antes de tiempo: se vuelve a mirar
  if (_RO.hold) return;   // sigue la espera de giro: _resetPanelAnims lo recalculará al soltarse (y el bloqueo sigue mientras tanto)
  RS._animGate = null;
  _rAnimGateRefreshUI();
}
function _rAnimGateRefreshUI() {
  try { if (RS._scroll) _updateContainerTouchAction(); } catch (_) {}   // touch-action del contenedor (modos horizontal/vertical)
}
// El navegador frena los temporizadores de una pestaña oculta: si al volver ya pasó la hora, el bloqueo se levanta al momento
// (y con él el touch-action), sin esperar a que el temporizador salte tarde.
document.addEventListener('visibilitychange', () => {
  const g = RS._animGate;
  if (!document.hidden && g && Date.now() >= g.until) { clearTimeout(RS._animGateT); _rAnimGateRelease(); }
});
// ¿Está cerrado el avance hacia delante desde la hoja idx (por defecto la actual) porque sus animaciones con final no han terminado?
function _rAnimBlockFwd(idx) {
  const g = RS._animGate;
  if (!g || g.idx !== (idx === undefined ? RS.idx : idx)) return false;
  return !!_RO.hold || Date.now() < g.until;
}

// ── Hit test de botones de capa ──────────────────────────────────────────────
// Helper: recibe coordenadas de ventana, devuelve la capa botón bajo el punto
function _rBtnHitTestCanvas(winX, winY) {
  if (!RS.canvas) return null;
  const _rect = RS.canvas.getBoundingClientRect();
  if (winX < _rect.left || winX > _rect.right || winY < _rect.top || winY > _rect.bottom) return null;
  const { pw, ph } = _panelDims(RS.idx);
  const _sc = Math.min(_rect.width / pw, _rect.height / ph);
  const _ox = (_rect.width  - pw * _sc) / 2;
  const _oy = (_rect.height - ph * _sc) / 2;
  const _tpx = (winX - _rect.left - _ox) / _sc;
  const _tpy = (winY - _rect.top  - _oy) / _sc;
  const _panel = RS.panels[RS.idx];
  return _panel ? _rBtnHitTest(_panel.layers || [], _tpx, _tpy, pw, ph, _panel) : null;
}

// Comprueba el alfa de la imagen renderizada de UNA capa en (lx,ly) — offset en
// px de página respecto a su propio centro, rotación ya deshecha. Devuelve
// true/false si pudo comprobarlo, o null si esa capa no tiene imagen alguna
// (ni _btnHitImg cacheado —solo se cachea ahí si la capa tiene botón— ni
// entrada en panel.layerImgs, que sí existe para cualquier capa con dataUrl).
// 'draw' (formato antiguo): la imagen cubre la página entera, origen (la.x,la.y).
// Resto (stroke, fill, pencil, watercolor, etc.): imagen recortada a su propio
// bbox — normalizar respecto al centro de esa caja.
function _rAlphaHitOwnBitmap(la, lx, ly, pw, ph, layers, panel) {
  let hitImg = la._btnHitImg;
  if (!hitImg && panel && panel.layerImgs && layers) {
    const idx = layers.indexOf(la);
    if (idx >= 0) hitImg = panel.layerImgs[idx];
  }
  if (!hitImg) return null;
  // Crear canvas offscreen la primera vez y cachearlo en la capa
  if (!la._btnAlphaOc) {
    const _oc = document.createElement('canvas');
    const nw = (hitImg.naturalWidth  || hitImg.width  || 256);
    const nh = (hitImg.naturalHeight || hitImg.height || 256);
    _oc.width = nw; _oc.height = nh;
    try {
      _oc.getContext('2d').drawImage(hitImg, 0, 0);
      la._btnAlphaOc = _oc;
    } catch(e) {
      la._btnAlphaOc = null;
      return true; // canvas CORS tainted → solo bbox
    }
  }
  if (!la._btnAlphaOc) return null;
  const boc = la._btnAlphaOc;
  // Mapear coordenadas locales → normalizado [0,1] → pixel del canvas offscreen.
  // Capas 'draw': la imagen cubre la página entera (pw×ph); el origen es (la.x, la.y).
  // Resto: imagen centrada de tamaño (la.width×pw) × (la.height×ph).
  const isDraw = (la.type === 'draw');
  const w = (la.width  || 1) * pw;
  const h = (la.height || 1) * ph;
  const nx = isDraw ? (lx + (la.x || 0.5) * pw) / pw
                    : (lx + w / 2) / w;
  const ny = isDraw ? (ly + (la.y || 0.5) * ph) / ph
                    : (ly + h / 2) / h;
  const px = Math.round(nx * boc.width);
  const py = Math.round(ny * boc.height);
  if (px < 0 || py < 0 || px >= boc.width || py >= boc.height) return false;
  try {
    return boc.getContext('2d').getImageData(px, py, 1, 1).data[3] > 10;
  } catch(e) { return true; }
}

// Alpha hit testing: devuelve true si el toque tiene alpha suficiente.
// lx/ly son coordenadas locales centradas en 0,0 (rotación ya deshecha).
// Soporta: GIF/APNG (canvas offscreen), e imágenes estáticas (draw, stroke, image, etc.)
//
// 'layers'/'panel' (opcionales): el botón de autor se asigna siempre a la capa
// "representante" de un grupo de dibujo a mano (stroke/draw — así se edita el
// grupo como una unidad desde el editor), pero si ese grupo se creó usando
// solo relleno/lápiz/acuarela, la imagen de esa capa representante está vacía
// y el contenido visible real está en la capa HERMANA (fill/pencil/watercolor,
// vinculada por _uid/_drawLayerId). Si el toque no tiene alfa en la imagen
// propia de 'la', se comprueban también las hermanas del mismo grupo antes de
// descartarlo — mismo criterio que el visor interno del editor (_edAlphaHit).
function _rAlphaHit(la, lx, ly, pw, ph, layers, panel) {
  // 1. Animaciones (GIF/APNG): usar su canvas offscreen existente
  const oc = la._animOc || la._gifOc;
  if (oc) {
    const w = (la.width  || 1) * pw;
    const h = (la.height || 1) * ph;
    const px = Math.round((lx + w / 2) / w * oc.width);
    const py = Math.round((ly + h / 2) / h * oc.height);
    if (px < 0 || py < 0 || px >= oc.width || py >= oc.height) return false;
    try {
      return oc.getContext('2d').getImageData(px, py, 1, 1).data[3] > 10;
    } catch(e) { return true; }
  }
  // 2. Bitmap estático de la propia capa (v42.81: si está oculta no cuenta; solo las capas visibles de su dibujo)
  const ownHit = la.hidden ? false : _rAlphaHitOwnBitmap(la, lx, ly, pw, ph, layers, panel);
  if (ownHit === true) return true;
  if (ownHit === false) {
    for (const sib of CxRead.mates(la, layers)) {
      if (!sib.hidden && _rAlphaHitOwnBitmap(sib, lx, ly, pw, ph, layers, panel) === true) return true;
    }
    return false;
  }
  return true; // sin imagen en absoluto → solo bbox
}

function _rBtnHitTest(layers, tapPx, tapPy, pw, ph, panel) {
  for (let i = layers.length - 1; i >= 0; i--) {
    const la = layers[i];
    if (!la || !la._buttonAction || CxRead.buttonOff(la, layers)) continue; // v42.81: una capa oculta no es botón
    // Usar posición actual de la trayectoria si está en movimiento, si no la original
    const cx = (la._pathCurX != null ? la._pathCurX : (la.x || 0.5)) * pw;
    const cy = (la._pathCurY != null ? la._pathCurY : (la.y || 0.5)) * ph;
    const hw = (la.width  || 1) * pw / 2;
    const hh = (la.height || 1) * ph / 2;
    const dx = tapPx - cx, dy = tapPy - cy;
    const ang = -(la.rotation || 0) * Math.PI / 180;
    const lx = dx * Math.cos(ang) - dy * Math.sin(ang);
    const ly = dx * Math.sin(ang) + dy * Math.cos(ang);
    if (Math.abs(lx) <= hw && Math.abs(ly) <= hh && _rAlphaHit(la, lx, ly, pw, ph, layers, panel)) return la;
  }
  return null;
}

// ── Bloqueo de navegación ────────────────────────────────────
// Reutilizable: cualquier acción que dispare una navegación DELIBERADA a una
// hoja concreta — la barra de navegación por hoja (mientras hay un
// dedo/cursor sobre ella) o un botón "ir a hoja..." colocado por el autor
// dentro de la obra — debe "apagar" momentáneamente la navegación genérica
// (swipe/tap/teclado de avance-retroceso normal). Sin esto, el mismo gesto
// que activa el salto deliberado — o el que llega justo después, mientras
// el salto todavía se está resolviendo (p.ej. el scroll instantáneo de
// _rGoToPanel en modo scroll) — podría interpretarse ADEMÁS como un
// avance/retroceso normal según en qué mitad de la pantalla cae.
let _navLocked = false;
function _navDisable() { _navLocked = true; }
function _navEnable()  { _navLocked = false; }

// Tiempo de margen tras un salto deliberado (botón de autor) antes de
// reactivar la navegación normal — cubre el instante en que _rGoToPanel
// todavía está resolviendo el scroll en modo horizontal/vertical.
const _NAV_RELOCK_MS = 400;
function _navGoToPanelLocked(idx) {
  _navDisable();
  _rGoToPanel(idx);
  setTimeout(_navEnable, _NAV_RELOCK_MS);
}

// Hoja "de recorrido dirigido" (Alberto): si tiene AL MENOS un botón de
// autor de tipo "ir a hoja...", la navegación normal (swipe/tap/teclado/
// barra de hojas) queda desactivada mientras se está viendo — solo se puede
// salir de ella usando alguno de esos botones. Se evalúa en el momento (no
// se guarda en una bandera de estado que haya que refrescar en cada sitio
// que cambia RS.idx) — siempre lee el panel actual directamente.
// Solo cuenta el tipo "page" — un botón "url" abre un enlace externo y no
// ofrece una salida real dentro del lector, así que su sola presencia no
// debe dejar al lector atrapado sin más forma de avanzar/retroceder.
function _panelHasNavButton(panel) {
  if (!panel) return false;
  if (panel._nav) return panel._nav.btn; // v41.68: resumen que sobrevive a que la hoja se suelte de memoria (ver _plEvict)
  if (!panel.layers) return false;
  return _plNavOf(panel.layers).btn;
}

// Hoja "destino de salto" (Alberto): si ALGÚN botón de autor en CUALQUIER
// hoja de la obra apunta a esta hoja como destino, no se puede retroceder
// DESDE ella — aunque esta hoja en concreto no tenga ningún botón propio.
// Ej.: un botón salta a la hoja 7 → desde la 7 no se puede ir a la 6, pero
// sí a la 8, 9, 10...; y de la 10 se puede volver a la 9, 8, 7 con
// normalidad, pero de nuevo no más allá de la 7. Es decir: bloquea SOLO el
// paso "hacia atrás" al salir de la hoja marcada, no el avance, y no afecta
// a hojas intermedias que no sean, ellas mismas, destino de ningún botón.
// Igual que _panelHasNavButton, se evalúa en el momento — no hay bandera
// que mantener sincronizada al crear/editar/borrar botones, así que
// funciona automáticamente con cualquier cambio guardado desde el editor.
function _panelIsJumpTarget(idx) {
  // v41.68: con el resumen _nav de cada hoja (cargada o escaneada, ver _plScanNav); sin él, mirando sus capas.
  return RS.panels.some(p => p && (p._nav
    ? p._nav.targets.indexOf(idx) >= 0
    : (p.layers && _plNavOf(p.layers).targets.indexOf(idx) >= 0)));
}

// Fija el touch-action del contenedor de scroll según el sentido que la
// hoja actual tenga prohibido:
//   - Con botón propio (_panelHasNavButton): prohibido AVANZAR — solo se
//     avanza usando el botón; retroceder sigue funcionando con normalidad.
//   - Destino de un salto (_panelIsJumpTarget): prohibido RETROCEDER — no
//     se puede volver a la hoja anterior desde aquí; avanzar sigue
//     funcionando con normalidad.
// Estos dos casos son intencionadamente opuestos y pueden, en teoría,
// coincidir en la misma hoja (tiene botón propio Y es además destino de
// otro salto) — en ese caso quedan bloqueadas las dos direcciones a la vez.
//
// BUG CORREGIDO — Alberto: "el botón funciona en PC, mal en táctil". Un
// elemento con overflow:scroll se convierte, a efectos de touch-action, en
// "el elemento que implementa el gesto de scroll" — y la restricción
// touch-action:none de sus antepasados (html/body, en este proyecto) NO SE
// PROPAGA dentro de él (documentado: MDN, y varios hilos de la spec de
// touch-action/pointerevents). Esto significa que, en hardware táctil real,
// el navegador puede empezar a desplazar #scrollReader de forma nativa, en
// el hilo de composición (para máxima fluidez), ANTES de que el
// preventDefault() del touchmove en JS (la corrección anterior) llegue a
// ejecutarse — es una carrera que Chromium de escritorio (y los eventos
// táctiles sintéticos que no son "trusted") no reproducen de la misma
// forma, por eso no aparecía en las pruebas. Fijar touch-action a nivel de
// CSS aquí elimina la carrera de raíz: el navegador ya sabe, antes de que
// el gesto arranque, qué sentido no debe reservarse para el scroll nativo.
//
// Mapeo confirmado (MDN, CSS-Tricks, contraintuitivo): el nombre del valor
// describe hacia dónde se desplaza el CONTENIDO, no el dedo — "pan-left"
// ocurre cuando el dedo se arrastra hacia la DERECHA (y "pan-up" cuando se
// arrastra hacia ABAJO). En este lector, retroceder (idx--) es arrastrar el
// dedo hacia la derecha en horizontal o hacia abajo en vertical — es decir,
// "pan-left"/"pan-up" — y avanzar (idx++) es "pan-right"/"pan-down".
function _updateContainerTouchAction() {
  const container = document.getElementById('scrollReader');
  if (!container) return;
  const isH = RS.navMode === 'horizontal';
  // v41.78: además, no se puede arrastrar hacia una hoja contigua que aún se está cargando (ver _plGateClosed).
  // v42.90: ni hacia una hoja que aún se está cargando ni mientras la actual tenga animaciones con final sin terminar (_rAnimBlockFwd).
  const blockFwd  = _panelHasNavButton(RS.panels[RS.idx]) || _rAnimBlockFwd() || _plGateClosed(RS.idx + 1);
  const blockBack = _panelIsJumpTarget(RS.idx) || _plGateClosed(RS.idx - 1);
  if (blockFwd && blockBack) {
    container.style.touchAction = 'none';
  } else if (blockFwd) {
    container.style.touchAction = isH ? 'pan-left' : 'pan-up';    // permite retroceder, bloquea avanzar
  } else if (blockBack) {
    container.style.touchAction = isH ? 'pan-right' : 'pan-down'; // permite avanzar, bloquea retroceder
  } else {
    container.style.touchAction = '';
  }
}

// Bloqueo transitorio (_navLocked, mientras se resuelve un salto deliberado)
// combinado con la prohibición de AVANZAR de una hoja con botón propio —
// usado por advance()/_vsForward(). Retroceder tiene su propia condición
// (_panelIsJumpTarget), comprobada aparte en goBack()/_vsBack() porque debe
// dejar pasar primero la revelación de texto hacia atrás en la misma hoja.
function _navBlockedFwd() {
  return _navLocked || _panelHasNavButton(RS.panels[RS.idx]);
}

// v41.54 — Marca «la próxima llegada a la hoja idx es un salto deliberado, no un retroceso» (ver _rGoToPanel).
// El listener de scroll la consume al llegar (_consumeFreshArrival); caduca sola (1,5 s) por si el salto no se
// produjera, para que un deslizamiento posterior hacia esa hoja no se confunda con un salto.
const _FRESH_ARRIVAL_MS = 1500;
function _markFreshArrival(idx) {
  RS._arrFresh = { idx, t: performance.now() };
}
function _consumeFreshArrival(si) {
  const f = RS._arrFresh;
  if (!f || f.idx !== si) return false;
  RS._arrFresh = null;
  return (performance.now() - f.t) < _FRESH_ARRIVAL_MS;
}

// Navegar a un panel específico respetando el estado del reader
function _rGoToPanel(idx) {
  if (idx < 0 || idx >= RS.panels.length) return;
  if (RS.navMode === 'horizontal' || RS.navMode === 'vertical') {
    // Modo scroll: desplazar el contenedor nativo — el listener 'scroll' de
    // _startScrollReader ya se encarga de actualizar RS.idx, activar el
    // canvas correcto, resetear animaciones y volver a renderizar en cuanto
    // el scroll llega a la posición (ver ese listener más abajo).
    //
    // BUG CORREGIDO (v_reader — verificado con test real): sin esto,
    // _rGoToPanel solo cambiaba RS.idx y volvía a renderizar sobre lo que
    // en ese momento fuera RS.ctx (el canvas de la hoja QUE SE ESTABA
    // VIENDO, no el destino) — el contenido de la hoja destino aparecía
    // pintado encima de la hoja visible, sin que la vista se moviera de
    // verdad a ninguna parte. Afectaba tanto a los botones "ir a hoja X" ya
    // existentes dentro de una obra como a cualquier navegación programática
    // a un índice concreto en modo scroll.
    //
    // BUG CORREGIDO (v_reader2 — Alberto, probando con obra de flujo de
    // texto largo: "el deslizador no tiene claro en qué parte de la barra
    // situarse"). Causa real: con behavior:'smooth', saltar de una hoja
    // lejana a otra (p.ej. de la 3 a la 50) anima el scroll pasando de
    // verdad por CADA hoja intermedia — y el listener 'scroll' de más abajo
    // recalcula RS.idx en cada una mientras dura la animación, así que el
    // valor del slider (actualizado desde _pageNavUpdate, dentro de
    // _render()) iba saltando de posición en posición en vez de ir directo
    // al destino. Cuantas más hojas de por medio, más visible el efecto.
    // behavior:'instant' resuelve el scroll de una vez, sin pasar por las
    // intermedias — el slider llega directo al valor final. El ARRASTRE del
    // slider en sí (evento 'input', que solo previsualiza la etiqueta sin
    // llamar aquí) no se toca y sigue exactamente igual.
    //
    // v41.54 — Petición de Alberto («hazlo con todos»): un salto DELIBERADO (botón «ir a hoja» del autor,
    // barra de hojas, «Volver a leer» de los créditos) no es «retroceder»: la hoja destino debe llegar como
    // en modo fixed (_initTextStep → primer texto si es secuencial, 0 si no), aunque el destino quede
    // detrás de la hoja actual. El listener 'scroll' de _startScrollReader trata cualquier movimiento hacia
    // atrás como retroceso natural (swipe/flecha) y deja TODOS los textos revelados; _markFreshArrival le
    // avisa de que esta llegada es nueva. El retroceso natural (_snapTo) no pasa por aquí y no cambia.
    const container = document.getElementById('scrollReader');
    if (container) {
      const isH   = RS.navMode === 'horizontal';
      const size  = isH ? container.clientWidth : container.clientHeight;
      if (size) {
        if (idx !== RS.idx) _markFreshArrival(idx);
        container.scrollTo({ left: isH ? idx * size : 0, top: isH ? 0 : idx * size, behavior: 'instant' });
        return;
      }
    }
    // Sin contenedor o medida válida: seguir como red de seguridad con el camino de modo fixed.
  }
  RS.idx = idx;
  RS.textStep = _initTextStep(idx);
  RS.fadeAlpha = 0;
  _resetPanelAnims(idx);
  _resizeCanvas();
  _render();
  _plOnArrive(idx, 'fwd'); // hoja aún sin cargar: se carga ya (ver _plOnReady)
}

function advance() {
  if (_navBlockedFwd()) return;
  // v41.52: la hoja actual aún se está cargando (sin haber fallado): no saltársela con toques repetidos.
  if (_plCurrentLoading()) return;
  if (RS.fadeRaf) { cancelAnimationFrame(RS.fadeRaf); RS.fadeRaf = null; RS.fadeAlpha = 0; }
  const panel = RS.panels[RS.idx];
  const tl    = panel?.texts || [];
  const isSeq = (panel?.text_mode || 'sequential') === 'sequential';

  if (isSeq && RS.textStep < tl.length) {
    _startFade(); RS.textStep++; _render(); return;
  }
  if (RS.idx < RS.panels.length - 1) {
    if (_rAnimBlockFwd()) return; // v42.90: la hoja tiene animaciones con final que aún no han terminado (los textos de arriba sí se revelan)
    if (_plGateClosed(RS.idx + 1)) { _plGateNotify(); return; } // v41.78: la siguiente aún se está cargando: no se pasa a ella
    RS.idx++; RS.textStep = _initTextStep(RS.idx); RS.fadeAlpha = 0;
    _resetPanelAnims(RS.idx); // reiniciar animaciones desde frame 0
    _resizeCanvas(); _render();
    _plOnArrive(RS.idx, 'fwd'); // hoja aún sin cargar: se carga ya (ver _plOnReady)
  }
}

function goBack() {
  if (_navLocked) return;
  if (RS.fadeRaf) { cancelAnimationFrame(RS.fadeRaf); RS.fadeRaf = null; RS.fadeAlpha = 0; }
  const panel = RS.panels[RS.idx];
  const isSeq = (panel?.text_mode || 'sequential') === 'sequential';

  if (isSeq && RS.textStep > 1) { RS.textStep--; RS.fadeAlpha = 0; _render(); return; }
  // Hoja destino de un salto (ver _panelIsJumpTarget): prohibido retroceder
  // desde aquí, aunque revelar texto hacia atrás en ESTA misma hoja (arriba)
  // sigue funcionando con normalidad.
  if (_panelIsJumpTarget(RS.idx)) return;
  if (RS.idx > 0) {
    if (_plGateClosed(RS.idx - 1)) { _plGateNotify(); return; } // v41.78: la anterior aún se está cargando: no se pasa a ella
    RS.idx--;
    const pp = RS.panels[RS.idx];
    RS.textStep  = (pp?.text_mode || 'sequential') === 'sequential' ? (pp?.texts || []).length : 0;
    RS.fadeAlpha = 0;
    _resetPanelAnims(RS.idx); // reiniciar animaciones desde frame 0
    _resizeCanvas(); _render();
    _plOnArrive(RS.idx, 'back'); // hoja aún sin cargar: se carga ya (ver _plOnReady)
  }
}

function _startFade() {
  if (RS.fadeRaf) { cancelAnimationFrame(RS.fadeRaf); RS.fadeRaf = null; }
  RS.fadeAlpha   = 1;
  const start    = performance.now();
  const duration = 400;
  function step(now) {
    const t = Math.min(1, (now - start) / duration);
    RS.fadeAlpha = 1 - t;
    _render();
    if (t < 1) RS.fadeRaf = requestAnimationFrame(step);
    else { RS.fadeRaf = null; RS.fadeAlpha = 0; _render(); }
  }
  RS.fadeRaf = requestAnimationFrame(step);
}

// ── PANTALLA FINAL DE CRÉDITOS ────────────────────────────────
// Se llama desde _render() cuando el panel actual es el de créditos.
// La posición del canvas ya la gestiona _resizeCanvas() normalmente.

function _hideCreditsButtons() {
  document.querySelectorAll('._cxCreditBtn').forEach(el => el.remove());
  // NO borrar _creditsLink/_creditsRestart — se reutilizan al volver a créditos
}

function _mountCreditsWhenScrollEnds(container, isH) {
  // Esperar a que el scroll-snap termine: detectar que la posición no cambia
  let lastPos = isH ? container.scrollLeft : container.scrollTop;
  let stable  = 0;
  function check() {
    if (!RS.isCredits) return; // el usuario ya navegó a otro panel
    const pos = isH ? container.scrollLeft : container.scrollTop;
    if (pos === lastPos) {
      stable++;
      if (stable >= 3) {
        _mountCreditsButtons();
        return;
      }
    } else {
      stable  = 0;
      lastPos = pos;
    }
    requestAnimationFrame(check);
  }
  requestAnimationFrame(check);
}

function _showCredits() {
  RS.isCredits = true;
  _hideCreditsButtons(); // limpiar botones previos antes de remontar
  _renderCredits();

  const isScrollMode = document.getElementById('scrollReader')?.className?.includes('scroll-');
  if (!isScrollMode) {
    _mountCreditsButtons();
  }
}

function _renderCredits() {
  const { pw, ph } = _panelDims(RS.idx);
  const ctx = RS.ctx;
  const isHoriz    = pw > ph;
  const socialText = RS._workSocial || '';
  const authorText = RS._workAuthor || '';

  ctx.clearRect(0, 0, pw, ph);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, pw, ph);
  ctx.textBaseline = 'middle';

  function wrapText(text, maxW) {
    const result = [];
    text.split('\n').forEach(para => {
      if (!para.trim()) { result.push(''); return; }
      const words = para.split(' ');
      let cur = '';
      words.forEach(w => {
        if (ctx.measureText(w).width > maxW) {
          if (cur) { result.push(cur); cur = ''; }
          let chunk = '';
          for (const ch of w) {
            const test = chunk + ch;
            if (ctx.measureText(test).width > maxW && chunk) { result.push(chunk); chunk = ch; }
            else chunk = test;
          }
          if (chunk) cur = chunk;
          return;
        }
        const test = cur ? cur + ' ' + w : w;
        if (ctx.measureText(test).width > maxW && cur) { result.push(cur); cur = w; }
        else cur = test;
      });
      if (cur) result.push(cur);
    });
    return result;
  }

  if (isHoriz) {
    const fRef = ph;
    const leftW = pw * 0.52, leftX = pw * 0.04, colGap = pw * 0.04;
    const rightCX = leftW + colGap + pw * 0.44 / 2;
    const socialMaxW = leftW - leftX - pw * 0.02;
    const socialFS = Math.round(fRef * 0.055);
    const authorFS = Math.round(fRef * 0.072);

    ctx.globalAlpha = 0.15; ctx.fillStyle = '#888';
    ctx.fillRect(leftW + colGap * 0.4, ph * 0.1, 1, ph * 0.8);
    ctx.globalAlpha = 1;

    let socialLines = [];
    if (socialText) {
      ctx.font = '400 ' + socialFS + 'px Arial, Helvetica, sans-serif';
      socialLines = wrapText(socialText, socialMaxW);
    }
    const socialLineH = socialFS * 1.5;
    const blockH = socialLines.length * socialLineH + (socialText ? socialFS * 1.2 : 0) + authorFS * 1.5;
    let y = (ph - blockH) / 2 + socialLineH * 0.5;
    if (socialText) {
      ctx.font = '400 ' + socialFS + 'px Arial, Helvetica, sans-serif';
      ctx.fillStyle = '#444'; ctx.textAlign = 'center';
      socialLines.forEach(line => { ctx.fillText(line, leftX + leftW / 2, y); y += socialLineH; });
      y += socialFS * 0.8;
    }
    ctx.font = '600 ' + authorFS + 'px Arial, Helvetica, sans-serif';
    ctx.fillStyle = '#222'; ctx.textAlign = 'center';
    ctx.fillText(authorText, leftX + leftW / 2, y);

    const logoFS = Math.round(fRef * 0.11), sloganFS = Math.round(fRef * 0.042), linkFS = socialFS;
    const lineH = ph * 0.09;
    const rightBlockH = lineH * 1.3 + logoFS + sloganFS * 2 + sloganFS * 3 + linkFS;
    const rightStartY = (ph - rightBlockH) / 2 + logoFS * 0.5;
    if (_iconImg && _iconImg.complete && _iconImg.naturalWidth > 0 && _logoImg && _logoImg.complete && _logoImg.naturalWidth > 0) {
      const lh = logoFS * 1.1;
      const lw2 = _logoImg.naturalWidth * (lh / _logoImg.naturalHeight);
      const iw2 = _iconImg.naturalWidth * (lh / _iconImg.naturalHeight);
      const gap = lh * 0.3;
      const startX = rightCX - (iw2 + gap + lw2) / 2, topY = rightStartY - lh * 0.8;
      ctx.drawImage(_iconImg, startX, topY, iw2, lh);
      ctx.drawImage(_logoImg, startX + iw2 + gap, topY, lw2, lh);
    } else if (_logoImg && _logoImg.complete && _logoImg.naturalWidth > 0) {
      const lh = logoFS * 1.1, lw2 = _logoImg.naturalWidth * (lh / _logoImg.naturalHeight);
      ctx.drawImage(_logoImg, rightCX - lw2/2, rightStartY - lh * 0.8, lw2, lh);
    }
    const sloganY = rightStartY + sloganFS * 2;
    ctx.font = '400 ' + sloganFS + 'px Arial, Helvetica, sans-serif'; ctx.fillStyle = '#555';
    ctx.fillText(I18n.t('tagline'), rightCX, sloganY);
    const linkY = sloganY + sloganFS * 3;
    ctx.font = '400 ' + linkFS + 'px Arial, Helvetica, sans-serif'; ctx.fillStyle = '#1a73e8';
    const _visitTxt = I18n.t('reader_visitMoreWorks');
    ctx.fillText(_visitTxt, rightCX, linkY);
    const lw = ctx.measureText(_visitTxt).width;
    ctx.beginPath(); ctx.strokeStyle = '#1a73e8'; ctx.lineWidth = Math.max(1, linkFS * 0.06);
    ctx.moveTo(rightCX - lw/2, linkY + linkFS * 0.6); ctx.lineTo(rightCX + lw/2, linkY + linkFS * 0.6); ctx.stroke();
    const restartFS = socialFS, restartY = linkY + linkFS * 2.2;
    ctx.font = '600 ' + restartFS + 'px Arial, Helvetica, sans-serif'; ctx.fillStyle = '#888';
    ctx.fillText(I18n.t('reader_backToReading'), rightCX, restartY);
    // Guardar coordenadas canvas para los botones HTML
    RS._creditsLink    = { cx: rightCX, cy: linkY,    fs: linkFS,    pw, ph };
    RS._creditsRestart = { cx: rightCX, cy: restartY, fs: restartFS, pw, ph };

  } else {
    const fRef = pw, cx = pw / 2, maxW = pw * 0.82;
    let authorY = ph * 0.11;
    const socialFS = Math.round(fRef * 0.038);
    if (socialText) {
      ctx.font = '400 ' + socialFS + 'px Arial, Helvetica, sans-serif';
      ctx.fillStyle = '#444'; ctx.textAlign = 'center';
      const socialLines = wrapText(socialText, maxW);
      const socialLineH = socialFS * 1.4, socialStartY = ph * 0.26;
      socialLines.forEach((line, i) => ctx.fillText(line, cx, socialStartY + i * socialLineH));
      authorY = socialStartY + socialLines.length * socialLineH + socialFS * 0.9;
    }
    ctx.font = '600 ' + Math.round(fRef * 0.055) + 'px Arial, Helvetica, sans-serif';
    ctx.fillStyle = '#222'; ctx.textAlign = 'center';
    ctx.fillText(authorText, cx, authorY);
    const lineH = ph * 0.09, logoFS = Math.round(fRef * 0.11), logoY = authorY + lineH * 1.3;
    if (_iconImg && _iconImg.complete && _iconImg.naturalWidth > 0 && _logoImg && _logoImg.complete && _logoImg.naturalWidth > 0) {
      const lh2 = logoFS * 1.1;
      const lw2 = _logoImg.naturalWidth * (lh2 / _logoImg.naturalHeight);
      const iw2 = _iconImg.naturalWidth * (lh2 / _iconImg.naturalHeight);
      const gap2 = lh2 * 0.3;
      const startX2 = cx - (iw2 + gap2 + lw2) / 2, topY2 = logoY - lh2 * 0.8;
      ctx.drawImage(_iconImg, startX2, topY2, iw2, lh2);
      ctx.drawImage(_logoImg, startX2 + iw2 + gap2, topY2, lw2, lh2);
    } else if (_logoImg && _logoImg.complete && _logoImg.naturalWidth > 0) {
      const lh2 = logoFS * 1.1, lw2 = _logoImg.naturalWidth * (lh2 / _logoImg.naturalHeight);
      ctx.drawImage(_logoImg, cx - lw2/2, logoY - lh2 * 0.8, lw2, lh2);
    }
    const sloganFS = Math.round(fRef * 0.042), sloganY = logoY + sloganFS * 2;
    ctx.font = '400 ' + sloganFS + 'px Arial, Helvetica, sans-serif'; ctx.fillStyle = '#555';
    ctx.fillText(I18n.t('tagline'), cx, sloganY);
    const linkFS = socialFS, linkY = sloganY + sloganFS * 3;
    ctx.font = '400 ' + linkFS + 'px Arial, Helvetica, sans-serif'; ctx.fillStyle = '#1a73e8';
    const _visitTxt2 = I18n.t('reader_visitMoreWorks');
    ctx.fillText(_visitTxt2, cx, linkY);
    const lw = ctx.measureText(_visitTxt2).width;
    ctx.beginPath(); ctx.strokeStyle = '#1a73e8'; ctx.lineWidth = Math.max(1, linkFS * 0.06);
    ctx.moveTo(cx - lw/2, linkY + linkFS * 0.6); ctx.lineTo(cx + lw/2, linkY + linkFS * 0.6); ctx.stroke();
    const restartFS = socialFS, restartY = linkY + linkFS * 2.2;
    ctx.font = '600 ' + restartFS + 'px Arial, Helvetica, sans-serif'; ctx.fillStyle = '#888';
    ctx.fillText(I18n.t('reader_backToReading'), cx, restartY);
    RS._creditsLink    = { cx, cy: linkY,    fs: linkFS,    pw, ph };
    RS._creditsRestart = { cx, cy: restartY, fs: restartFS, pw, ph };
  }
}

function _mountCreditsButtons() {
  const cl = RS._creditsLink;
  const cr = RS._creditsRestart;
  if (!cl || !cr) return;

  // Posición real del canvas en pantalla (funciona en modo fixed y scroll)
  const rect = RS.canvas.getBoundingClientRect();
  const cW = rect.width;
  const cH = rect.height;
  const sx = cW / cl.pw;
  const sy = cH / cl.ph;

  function makeBtn(data, isLink) {
    const el = isLink ? document.createElement('a') : document.createElement('button');
    if (isLink) { el.href = 'https://comxow.com/'; el.target = '_blank'; el.rel = 'noopener'; }
    el.className = '_cxCreditBtn';
    // Coordenadas canvas → pantalla
    const screenX = rect.left + data.cx * sx;
    const screenY = rect.top  + data.cy * sy;
    const bw = Math.round(data.fs * 10 * sx);
    const bh = Math.round(data.fs * 3  * sy);
    el.style.cssText = [
      'position:fixed',
      'left:'   + Math.round(screenX - bw/2) + 'px',
      'top:'    + Math.round(screenY - bh/2) + 'px',
      'width:'  + bw + 'px',
      'height:' + bh + 'px',
      'z-index:2147483647',
      'background:transparent',
      'border:none',
      'outline:none',
      '-webkit-appearance:none',
      'appearance:none',
      'cursor:pointer',
      'pointer-events:all',
      'touch-action:manipulation',
      '-webkit-tap-highlight-color:transparent',
      'padding:0',
      'margin:0',
      'display:block',
    ].join(';');
    return el;
  }

  const lk = makeBtn(cl, true);
  document.body.appendChild(lk);

  const rb = makeBtn(cr, false);
  rb.addEventListener('click',    e => { e.stopPropagation(); _creditsClick(); });
  rb.addEventListener('touchend', e => { e.stopPropagation(); e.preventDefault(); _creditsClick(); }, { passive: false });
  document.body.appendChild(rb);
}

function _resetCredits() {
  RS.isCredits = false;
  _hideCreditsButtons();
}

function _creditsClick() {
  // v40.61 — Petición de Alberto: NO recargar la página (window.location.reload()
  // volvía a descargar toda la obra) — la obra ya está entera en memoria
  // (RS.panels), así que basta con navegar a la hoja 0. Se usa la MISMA
  // vía que cualquier botón "ir a hoja X" del autor o la barra de hojas
  // (_navGoToPanelLocked → _rGoToPanel): reinicia textStep, fadeAlpha, el zoom
  // (_rzReset, dentro de _resizeCanvas) y las animaciones de esa hoja
  // (_resetPanelAnims) — funciona igual en modo fixed que en scroll horizontal/
  // vertical. _render() ya limpia créditos (_resetCredits/_hideCreditsButtons) en
  // cuanto detecta que el panel destino no es el de créditos, así que no hay que
  // llamarlo aparte. El resto de hojas quedan igual de "primera lectura" que la 0:
  // cada navegación (avanzar/retroceder/saltar) ya reinicia SIEMPRE la hoja de
  // llegada a frame 0 — ver el comentario de RZ más arriba — así que no hace falta
  // reiniciarlas todas de golpe aquí, solo la que se visita.
  //
  // v41.53 — Petición de Alberto: «los textos de la hoja 1 deben volver a verse secuencialmente si así
  // está establecido». En modo fixed ya era así (_rGoToPanel → _initTextStep → primer texto), pero en
  // scroll horizontal/vertical la llegada la resuelve el listener 'scroll' de _startScrollReader, que
  // trata cualquier movimiento hacia atrás (créditos → hoja 1) como «retroceder» y deja TODOS los textos
  // revelados (textStep = nº de textos). Aquí no se retrocede: se vuelve a empezar.
  // v41.54: esa marca de «llegada nueva» ya la pone _rGoToPanel para TODOS los saltos deliberados (botones
  // del autor, barra de hojas y este reinicio), así que aquí basta con navegar.
  _navGoToPanelLocked(0);
}


// ── CONTROLES ─────────────────────────────────────────────────
function _updateCounter() { /* sin pastilla — no se muestra */ }

function _showControls() { /* botones de esquina siempre visibles */ }

// El navegador transforma las coordenadas táctiles al sistema del usuario.
// "Izquierda del usuario" es siempre endX < W/2, independientemente del ángulo.
function _isBackSide(endX, endY) {
  return endX < window.innerWidth / 2;
}

function _setupControls() {
  // closeBtn y fullscreenToggle configurados en DOMContentLoaded

  // Teclado PC
  RS.keyHandler = e => {
    if (['ArrowRight','ArrowDown','Space','Enter'].includes(e.code)) { e.preventDefault(); advance(); }
    if (['ArrowLeft','ArrowUp'].includes(e.code))                    { e.preventDefault(); goBack(); }
    if (e.key === 'Escape') {
      if (RS.isEmbed) { try { window.parent.postMessage({ type: 'reader:close' }, '*'); } catch(_) {} }
      else _doClose();
    }
  };
  document.addEventListener('keydown', RS.keyHandler);

  // Swipe táctil con AbortController
  RS.ac = new AbortController();
  const sig = { signal: RS.ac.signal };
  let sx = null, sy = null, cancelled = false;
  // Zoom táctil (pellizco/paneo) — ver módulo RZ más arriba.
  let _rzArmTimer = null, _rzArmed = false, _rzPanning = false, _rzPanned = false;
  let _rzPanTx0 = 0, _rzPanTy0 = 0, _rzPanOrig = null;

  RS.canvas.addEventListener('touchstart', e => {
    if (_rzArmTimer) { clearTimeout(_rzArmTimer); _rzArmTimer = null; }
    if (e.touches.length >= 2) {
      // Segundo dedo: es un pellizco — cancelar cualquier candidatura a swipe/paneo.
      sx = null; sy = null; cancelled = false; _rzArmed = false; _rzPanning = false;
      _rzPinchStart(RS.canvas, e.touches);
      return;
    }
    // Un solo dedo: capturar posición YA (para que un tap rápido siga
    // funcionando exactamente igual que siempre), pero esperar
    // RZ_TOUCH_DELAY_MS antes de "armar" el paneo en vivo — así, si llega
    // un segundo dedo durante ese margen, se cede el control al pellizco
    // de arriba sin que este dedo haya llegado a mover nada todavía.
    sx = e.touches[0].clientX; sy = e.touches[0].clientY;
    cancelled = false; _rzArmed = false; _rzPanning = false; _rzPanned = false;
    _rzArmTimer = setTimeout(() => {
      _rzArmTimer = null;
      _rzArmed = true;
      if (RZ.scale > 1) {
        _rzPanning = true;
        _rzPanOrig = _rzOrigRect(RS.canvas);
        _rzPanTx0 = RZ.tx; _rzPanTy0 = RZ.ty;
      }
    }, RZ_TOUCH_DELAY_MS);
  }, { passive: true, ...sig });

  RS.canvas.addEventListener('touchmove', e => {
    if (e.touches.length >= 2) { _rzPinchMove(e.touches); e.preventDefault(); return; }
    if (sx === null) return;
    if (_rzPanning) {
      RZ.tx = _rzPanTx0 + (e.touches[0].clientX - sx);
      RZ.ty = _rzPanTy0 + (e.touches[0].clientY - sy);
      _rzClamp(_rzPanOrig);
      _rzApply(RS.canvas);
      _rzPanned = true;
      e.preventDefault();
      return;
    }
    const dy = e.touches[0].clientY - sy;
    if (Math.abs(dy) > 30) cancelled = true;
  }, { passive: false, ...sig });

  RS.canvas.addEventListener('touchend', e => {
    if (_rzArmTimer) { clearTimeout(_rzArmTimer); _rzArmTimer = null; }
    if (_rzPinch) { _rzPinchEnd(); sx = null; return; } // venía de un pellizco — no navegar
    if (_rzPanning) { _rzPanning = false; sx = null; if (_rzPanned) return; } // paneo real — no navegar
    if (sx === null) return;
    const endX = e.changedTouches[0].clientX;
    const endY = e.changedTouches[0].clientY;
    const dx   = Math.abs(endX - sx);
    const dy   = Math.abs(endY - sy);
    const wasCancelled = cancelled;
    sx = null; cancelled = false;

    // Botones de capa: prioridad absoluta (incluso sobre cancelled/swipe)
    const _bhit = _rBtnHitTestCanvas(endX, endY);
    if (_bhit) {
      const _ba = _bhit._buttonAction;
      if (_ba.type === 'page') { _navGoToPanelLocked(_ba.pageIdx); return; }
      // v42.81: un enlace solo con un toque; un deslizamiento que acaba encima sigue como navegación
      if (_ba.type === 'url' && !wasCancelled && dx < 30 && dy < 30) { CxLink.open(_ba.url); return; }
    }

    if (wasCancelled) return;
    if (dy > 40) return;
    // En créditos: swipe horizontal o tap en mitad izquierda → navegar atrás.
    // Tap en mitad derecha o sobre botones HTML → el overlay gestiona.
    if (RS.isCredits) {
      if (dx > 30 && dx > dy * 1.5) { goBack(); return; } // swipe
      if (dx < 20 && dy < 20 && endX < window.innerWidth * 0.5) { goBack(); return; } // tap izq
      return; // tap derecha: el overlay HTML gestiona los clicks
    }
    // Navegación normal
    if (_isBackSide(endX, endY)) goBack(); else advance();
  }, { passive: true, ...sig });

  // PC: Ctrl+rueda para zoom hacia el cursor (estándar del resto de la web)
  RS.canvas.addEventListener('wheel', e => {
    _rzWheelZoom(e, RS.canvas);
  }, { passive: false, ...sig });

  // RATÓN / PC: detección de botones de capa + arrastre para panear cuando ya hay zoom
  let _mpX = null, _mpY = null, _mpPanning = false, _mpPanTx0 = 0, _mpPanTy0 = 0, _mpPanOrig = null;
  RS.canvas.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse') return;
    _mpX = e.clientX; _mpY = e.clientY;
    _mpPanning = RZ.scale > 1;
    if (_mpPanning) {
      _mpPanOrig = _rzOrigRect(RS.canvas);
      _mpPanTx0 = RZ.tx; _mpPanTy0 = RZ.ty;
    }
  }, { passive: true, ...sig });
  RS.canvas.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || _mpX === null || !_mpPanning) return;
    RZ.tx = _mpPanTx0 + (e.clientX - _mpX);
    RZ.ty = _mpPanTy0 + (e.clientY - _mpY);
    _rzClamp(_mpPanOrig);
    _rzApply(RS.canvas);
  }, { passive: true, ...sig });
  RS.canvas.addEventListener('pointerup', e => {
    if (e.pointerType !== 'mouse' || _mpX === null) return;
    const _mdx = Math.abs(e.clientX - _mpX), _mdy = Math.abs(e.clientY - _mpY);
    const _wasPanning = _mpPanning;
    _mpX = null; _mpY = null; _mpPanning = false;
    if (_wasPanning) return; // fue paneo, no un clic de botón
    // Botones de capa: prioridad absoluta — mismo criterio que el resto de
    // manejadores (touchend de fixed/scroll, pointerup de scroll).
    const _bhit = _rBtnHitTestCanvas(e.clientX, e.clientY);
    if (_bhit) {
      const _ba = _bhit._buttonAction;
      if (_ba.type === 'page') { _navGoToPanelLocked(_ba.pageIdx); return; }
      if (_ba.type === 'url' && _mdx <= 15 && _mdy <= 15) { CxLink.open(_ba.url); return; } // v42.81: enlace solo con clic
    }
    if (_mdx > 15 || _mdy > 15) return; // fue un arrastre, no un clic
  }, { passive: true, ...sig });
}

// ── UI HELPERS ────────────────────────────────────────────────
function _readerToast(msg, duration) {
  let el = document.getElementById('readerToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'readerToast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.remove('rt-hide');
  el.classList.add('rt-show');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => {
    el.classList.remove('rt-show');
    el.classList.add('rt-hide');
  }, duration || 2500);
}


function setLoadingMsg(msg) { const el = document.getElementById('loadingMsg'); if (el) el.textContent = msg; }
function setLoadingProgress(pct, label) {
  const bar = document.getElementById('loadingBar');
  const lbl = document.getElementById('loadingLabel');
  if (bar) bar.style.width = Math.round(Math.min(100, Math.max(0, pct))) + '%';
  if (lbl) lbl.textContent = label || '';
}

function _updateOGMeta(title, author, coverUrl) {
  const t = (title || 'ComXow') + ' — ComXow';
  const d = author ? I18n.t('reader_ogDescriptionWithAuthor', { author }) : I18n.t('reader_ogDescriptionDefault');
  document.title = t;
  document.querySelector('meta[property="og:title"]')       ?.setAttribute('content', t);
  document.querySelector('meta[property="og:description"]') ?.setAttribute('content', d);
  document.querySelector('meta[name="twitter:title"]')      ?.setAttribute('content', t);
  document.querySelector('meta[name="twitter:description"]')?.setAttribute('content', d);
  if (coverUrl) {
    document.querySelector('meta[property="og:image"]')      ?.setAttribute('content', coverUrl);
    document.querySelector('meta[property="og:image:width"]') ?.setAttribute('content', '');
    document.querySelector('meta[property="og:image:height"]')?.setAttribute('content', '');
    document.querySelector('meta[name="twitter:image"]')      ?.setAttribute('content', coverUrl);
  }
}
function showError(msg) {
  document.getElementById('loadingScreen').classList.add('hidden');
  document.getElementById('errorScreen').classList.remove('hidden');
  const el = document.getElementById('errorMsg');
  if (el) el.textContent = msg;
}
