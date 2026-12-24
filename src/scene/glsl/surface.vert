uniform float uTime;
uniform vec4 uMotion;
uniform vec4 uEvening;
uniform int uKind;
attribute vec3 aEdge;
attribute vec3 aTarget;
attribute vec3 aAxis;
attribute vec4 aData;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vEdge;
varying vec4 vData;
varying float vSeed;

void main() {
  vec3 p=position;
  vec3 n=normal;
  float roof=uMotion.x, approach=uMotion.y, leaf=uMotion.z, fan=uMotion.w;
  float seed=0.0;
  #ifdef FORM_JOINERY
    float w=smoothstep(.0,.95,roof);
    // Taper the andon into the pagoda's continuous inner frame.
    vec3 destination=vec3(p.x*.415, p.y*.795+.02, p.z*.415);
    float arch=pow(max(abs(p.x),abs(p.z))/.75,2.);
    destination.y+=.055*arch;
    if (uKind==M_PAPER) destination.xz*=.88;
    p=mix(p,destination,w);
    p.xz*=1.-smoothstep(.72,1.,roof);
  #endif

  #ifdef FORM_EAVES
    // Every shingle begins on a cedar rail. The folds rise in succession.
    float unfold=smoothstep(.035+.15*aData.x,.91+.09*aData.x,roof);
    p=mix(aTarget,p,unfold);
    float curl=sin(unfold*3.14159);
    if(uKind==M_TILE) {
      p.y+=curl*(.16*pow(min(abs(p.x),abs(p.z))*1.5,3.)-.07);
      p.xz*=1.+.16*curl;
    }
  #endif

  #ifdef FORM_BLADE
    // A branch centerline first opens into a lobe. The same vertices
    // subsequently sweep around the ferrule onto the pleated canopy.
    float open=smoothstep(.02,.93,leaf);
    vec3 closed=aAxis;
    p=mix(closed,p,open);
    p.z+=sin(open*3.14159)*.12*sin(21.99115*aData.w);
    p=mix(p,aTarget,fan);
    p.z+=.11*sin(fan*3.14159)*sin(43.9823*aData.w)*aData.z;
  #endif

  #ifdef FORM_RIBS
    float r=aData.x;
    float trunk=1.-smoothstep(.0,.96,leaf);
    float spread=smoothstep(.04,.92,fan);
    float radius=(.20+trunk*2.75)*(1.15-r*.87)*aData.y;
    p=mix(aAxis,aTarget,1.-trunk);
    p+=normal*radius*.025;
    p=mix(p,position,spread);
  #endif

  #ifdef FORM_WOOD
    p=mix(position,aTarget,smoothstep(.0,1.,leaf));
  #endif

  #ifdef USE_INSTANCING
    seed=fract(dot(instanceMatrix[3].xyz,vec3(13.145,5.76,7.13)));
    if(uKind==M_FOLIAGE||uKind==M_PETAL) {
      p.z+=.006*sin(3.2*seed+uTime*1.05+instanceMatrix[3].x*4.)*length(position)*10.;
    }
    p=(instanceMatrix*vec4(p,1.)).xyz;
    n=mat3(instanceMatrix)*n;
  #endif
  vec4 world=modelMatrix*vec4(p,1.);
  vWorld=world.xyz;
  vLocal=p;
  vNormal=normalize(mat3(modelMatrix)*n);
  vEdge=aEdge;
  vData=aData;
  vSeed=seed;
  gl_Position=projectionMatrix*viewMatrix*world;
}
