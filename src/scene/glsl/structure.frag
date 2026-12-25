uniform sampler2D uMap;
#ifdef NIGHTFALL
#include <nightfall>
#endif
#ifdef FOCAL
#include <patina>
varying vec3 localEye;
#endif
uniform vec4 uFrame;
uniform float uLight;
uniform bool uDirect;
uniform bool uLow;
#include <focus>
varying vec3 surface;
float pattern(vec3 p){
  p=fract(p*.1027);
  p+=dot(p,p.zyx+33.45);
  return fract((p.x+p.z)*p.y);
}
void main(){
  vec2 plane=surface.xy/max(.001,-surface.z);
  vec2 uv=(plane-uFrame.xz)/(uFrame.yw-uFrame.xz);
  vec3 color;
  #ifdef VAULT
    vec2 edge=abs(uv-.5);
    vec3 fog=vec3(.024,.048,.079)+vec3(.055,.116,.169)*smoothstep(-.29,.45,plane.y);
    color=mix(texture2D(uMap,uv,1.).rgb,fog,smoothstep(.455,.515,max(edge.x,edge.y)));
    #ifdef NIGHTFALL
      color+=moonbeam(surface+cameraPosition);
    #endif
    color=mix(vec3(.04+.17*dot(color,vec3(.299,.587,.114))),color,uLight);
    gl_FragColor=vec4(color,uDirect?1.:0.);
  #else
    vec3 normal=normalize(cross(dFdx(surface),dFdy(surface)));
    #ifdef FOCAL
      vec3 E=normalize(localEye-surface);
    #else
      vec3 E=normalize(cameraPosition-surface);
    #endif
    float facing=abs(dot(E,normal));
    float key=dot(normal,normalize(vec3(-.55,.61,.56)));
    float shine=pow(abs(dot(normal,normalize(E+vec3(-.25,.86,-.23)))),24.);
    float edge=1.-smoothstep(.2,.98,facing);
    #ifdef FOCAL
      color=patina(surface,E,normal);
      float glint=pow(abs(dot(normal,normalize(E+vec3(-.49,.68,.25)))),42.);
      color+=vec3(.066,.093,.13)*(glint*.8+pow(edge,3.)*.25);
      #ifdef MODEL_02
        color*=vec3(1.11,.62,.71);
      #elif defined(MODEL_08)
        color*=vec3(1.32,1.16,1.);
      #elif defined(MODEL_07)
        color+=vec3(.075,.034,.008)*smoothstep(.26,.86,color.r);
      #endif
    #elif defined(BARK)
      float fiber=sin(dot(surface,vec3(43.7,5.7,73.7))+4.*sin(6.*surface.y+7.*surface.x));
      float ridges=pattern(floor(surface*vec3(83.,17.,83.)));
      float moss=.5+.5*sin(dot(surface,vec3(15.53,21.77,12.1))+ridges*4.);
      color=vec3(.096,.072,.061)*(.48+.19*fiber+.53*ridges);
      color+=vec3(.124,.146,.036)*moss*max(0.,normal.y);
      color+=vec3(.032,.058,.096)*(.61*edge+.67*shine+.68*max(0.,key));
      color=mix(color,vec3(.083,.144,.219),smoothstep(8.,57.,-surface.z)*.57);
    #elif defined(GREEN)
      color=vec3(.036,.058,.049)*(.64+.47*key)+vec3(.093,.133,.153)*(.45*edge+.39*shine);
    #else
      // A fixed, perspective-correct UV chart per physical surface family.
      // Timber behind a screen has its own irradiance, separate from the paper.
      vec3 tex=texture2D(uMap,uv,-.39).rgb;
      float inside=1.-smoothstep(.493,.504,max(abs(uv.x-.5),abs(uv.y-.5)));
      vec3 diffuse=vec3(.068,.078,.093)*(.65+.3*key);
      color=mix(diffuse,tex,inside);
      color*=.973+.049*key;
      color+=vec3(.126,.144,.182)*shine*(.06+.32*tex.b);
      color+=.032*edge*tex;
    #endif
    #ifdef NIGHTFALL
      color+=moonbeam(surface);
    #endif
    float grey=dot(color,vec3(.33,.56,.11));
    float clay=.045+.47*grey+.074*abs(key)+.051*edge+.058*shine;
    vec3 graphite=vec3(.96,.98,1.)*clay;
    float mask=nearness();
    gl_FragColor=vec4(mix(graphite,color,uLight),uDirect?1.:mask);
  #endif
}
