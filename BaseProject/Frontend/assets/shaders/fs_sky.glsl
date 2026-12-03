#version 300 es
precision highp float;
/*
Skybox: el color final es directamente la textura, sin iluminación.
Basado en fs_color_texture.glsl del repo TC2008B (sin el mix con v_color).
*/

in vec2 v_texCoord;

uniform sampler2D u_texture;

out vec4 outColor;

void main() {
    outColor = texture(u_texture, v_texCoord);
}
