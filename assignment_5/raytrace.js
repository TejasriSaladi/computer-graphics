(() => {
  const app = {
    gl: null,
    canvas: null,
    program: null,
    buffers: {},
    attribs: {},
    uniforms: {},
    lightPos: [-5.0, 3.0, 5.0],
    choice: 1,

    vertexShaderCode: `#version 300 es
        in vec3 aPosition;
        void main() {
            gl_Position = vec4(aPosition, 1.0);
        }`,

    fragShaderCode: `#version 300 es
        precision mediump float;
        uniform vec3 uLightPosition;
        uniform int choice;
        out vec4 fragColor;
        struct Sphere { vec3 center; float radius; vec3 color; float shininess; };
        struct Ray { vec3 origin; vec3 direction; };
        vec3 cameraPos = vec3(0.0, 0.0, 1.0);
        float intersectSphere(vec3 rayOrg, vec3 rayDir, Sphere sphere) {
            vec3 v = rayOrg - sphere.center;
            float a = dot(rayDir, rayDir);
            float b = 2.0 * dot(v, rayDir);
            float c = dot(v, v) - sphere.radius * sphere.radius;
            float D = b*b - 4.0*a*c;
            if (D < 0.0) return 0.0;
            float pt1 = (-b - sqrt(D)) / (2.0*a);
            float pt2 = (-b + sqrt(D)) / (2.0*a);
            return min(pt1, pt2);
        }
        vec3 phongShading(vec3 n, vec3 p, vec3 c, float aSpec) {
            vec3 L = normalize(uLightPosition - p);
            vec3 v = normalize(cameraPos - p);
            vec3 r = normalize(reflect(-L, n));
            float I = 1.0;
            float diff = I * max(dot(L, n), 0.0);
            float spec = I * pow(max(dot(v, r), 0.0), aSpec);
            float amb = I * 0.3;
            return diff*c + amb*c + spec*vec3(1.0);
        }
        vec3 phongShadingNoSpec(vec3 n, vec3 p, vec3 c) {
            vec3 L = normalize(uLightPosition - p);
            float I = 1.0;
            float diff = I * max(dot(L, n), 0.0);
            float amb = I * 0.3;
            return diff*c + amb*c;
        }
        void main() {
            Sphere s[7];
            s[0] = Sphere(vec3(0.15,-0.3,0.0),0.2,vec3(0.0,0.58,0.3),12.0);
            s[1] = Sphere(vec3(-0.2,-0.35,0.1),0.2,vec3(0.0,0.8,0.0),10.0);
            s[2] = Sphere(vec3(0.3,0.04,0.0),0.2,vec3(0.0,0.6,0.6),20.0);
            s[3] = Sphere(vec3(0.15,0.38,-0.2),0.22,vec3(0.0,0.45,0.75),15.0);
            s[4] = Sphere(vec3(-0.25,0.7,-0.7),0.28,vec3(0.0,0.26,0.8),25.0);
            s[5] = Sphere(vec3(-0.65,0.45,-0.9),0.28,vec3(0.3,0.15,0.6),18.0);
            s[6] = Sphere(vec3(-0.45,0.08,-1.5),0.4,vec3(0.45,0.15,0.45),14.0);
            Ray ray; ray.origin = cameraPos;
            vec2 sp = gl_FragCoord.xy / vec2(600.0,600.0);
            ray.direction = normalize(vec3(sp*2.0-1.0,-1.0));
            float minT = 1e8; int hit = -1;
            for(int i=0;i<7;i++){float t=intersectSphere(ray.origin,ray.direction,s[i]);if(t>0.0&&t<minT){minT=t;hit=i;}}
            if(hit==-1){fragColor=vec4(0.0);return;}
            vec3 P = ray.origin + minT*ray.direction;
            vec3 N = normalize(P - s[hit].center);
            vec3 color = phongShading(N,P,s[hit].color,s[hit].shininess);
            vec3 colorNoSpec = phongShadingNoSpec(N,P,s[hit].color);
            bool shadow=false;
            for(int i=0;i<7;i++){if(i==hit)continue;float t=intersectSphere(P,normalize(uLightPosition-P),s[i]);if(t>0.0){shadow=true;break;}}
            Ray refl; refl.origin=P+0.001*N; refl.direction=normalize(reflect(ray.direction,N));
            minT=1e8; int hit2=-1;
            for(int i=0;i<7;i++){float t=intersectSphere(refl.origin,refl.direction,s[i]);if(t>0.0&&t<minT){minT=t;hit2=i;}}
            vec3 rcol=vec3(0.0);vec3 rcolNo=vec3(0.0);
            if(hit2!=-1){P=refl.origin+minT*refl.direction;N=normalize(P-s[hit2].center);
            rcol=phongShading(N,P,s[hit2].color,s[hit2].shininess);
            rcolNo=phongShadingNoSpec(N,P,s[hit2].color);}
            if(choice==1||(choice==3&&!shadow))fragColor=vec4(color,1.0);
            else if(choice==2||(choice==4&&!shadow))fragColor=vec4(color+0.5*rcol,1.0);
            else if(choice==3&&shadow)fragColor=vec4(0.4*colorNoSpec,1.0);
            else fragColor=vec4(0.4*(colorNoSpec+0.5*rcolNo),1.0);
        }`,

    init() {
      this.canvas = document.getElementById("RayTracing");
      this.gl = this.canvas.getContext("webgl2");
      if (!this.gl) return alert("WebGL2 not supported");

      this.program = this.createProgram(
        this.vertexShaderCode,
        this.fragShaderCode
      );
      this.setupLocations();
      this.initBuffers();
      this.setupEvents();
      this.render();
    },

    createShader(type, src) {
      const s = this.gl.createShader(type);
      this.gl.shaderSource(s, src);
      this.gl.compileShader(s);
      if (!this.gl.getShaderParameter(s, this.gl.COMPILE_STATUS))
        console.error("Shader compile error:", this.gl.getShaderInfoLog(s));
      return s;
    },

    createProgram(vsSrc, fsSrc) {
      const vs = this.createShader(this.gl.VERTEX_SHADER, vsSrc);
      const fs = this.createShader(this.gl.FRAGMENT_SHADER, fsSrc);
      const prog = this.gl.createProgram();
      this.gl.attachShader(prog, vs);
      this.gl.attachShader(prog, fs);
      this.gl.linkProgram(prog);
      if (!this.gl.getProgramParameter(prog, this.gl.LINK_STATUS))
        console.error("Program link error:", this.gl.getProgramInfoLog(prog));
      this.gl.useProgram(prog);
      return prog;
    },

    initBuffers() {
      const verts = new Float32Array([
        -1, 1, 0, 1, 1, 0, -1, -1, 0, -1, -1, 0, 1, 1, 0, 1, -1, 0,
      ]);
      const buf = this.gl.createBuffer();
      this.gl.bindBuffer(this.gl.ARRAY_BUFFER, buf);
      this.gl.bufferData(this.gl.ARRAY_BUFFER, verts, this.gl.STATIC_DRAW);
      this.buffers.square = buf;
    },

    setupLocations() {
      const g = this.gl,
        p = this.program;
      this.attribs.position = g.getAttribLocation(p, "aPosition");
      this.uniforms.light = g.getUniformLocation(p, "uLightPosition");
      this.uniforms.choice = g.getUniformLocation(p, "choice");
      g.enableVertexAttribArray(this.attribs.position);
    },

    setupEvents() {
      const slider = document.getElementById("LightSlider");
      slider.addEventListener("input", (e) => {
        this.lightPos = [parseFloat(e.target.value), 3.0, 5.0];
        this.render();
      });
      window.setChoice = (ch) => {
        this.choice = ch;
        this.render();
      };
    },

    render() {
      const g = this.gl;
      g.viewport(0, 0, this.canvas.width, this.canvas.height);
      g.clearColor(0, 0, 0, 1);
      g.clear(g.COLOR_BUFFER_BIT);
      g.bindBuffer(g.ARRAY_BUFFER, this.buffers.square);
      g.vertexAttribPointer(this.attribs.position, 3, g.FLOAT, false, 0, 0);
      g.uniform3fv(this.uniforms.light, this.lightPos);
      g.uniform1i(this.uniforms.choice, this.choice);
      g.drawArrays(g.TRIANGLES, 0, 6);
    },
  };

  window.webGLStart = () => app.init();
})();
