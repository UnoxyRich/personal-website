Shader "MapleReplay/Autumn"
{
    SubShader
    {
        Pass
        {
            Cull Off
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5
            #pragma multi_compile _ LOD_FADE_CROSSFADE
            #pragma multi_compile _ MAPLE_WIND
            #include "UnityCG.cginc"

            float _Gust;
            struct Varyings { float4 pos : SV_POSITION; float3 color : COLOR; };
            Varyings vert(float4 vertex : POSITION, float4 tone : COLOR)
            {
                Varyings o;
                #ifdef MAPLE_WIND
                    float y = max(vertex.y, 0.0);
                    float phase = _Gust + unity_ObjectToWorld[0].w * .23;
                    float bend = y * y * .015;
                    float flutter = smoothstep(1.3, 3.6, y) * .042;
                    vertex.x += bend * sin(phase + y * .5) + flutter * sin(phase * 4 + vertex.z * 2.5 + y);
                    vertex.z += bend * .3 * cos(phase * 1.31 + vertex.x * .65);
                #endif
                o.pos = UnityObjectToClipPos(vertex);
                o.color = tone.rgb * float3(.91,.95,.99) * (.54 + .56 * saturate(.18 * vertex.y + .14));
                return o;
            }
            float4 frag(Varyings i) : SV_Target
            {
                UNITY_APPLY_DITHER_CROSSFADE(i.pos.xy);
                return float4(i.color,1);
            }
            ENDCG
        }
    }
}
