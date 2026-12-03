#version 300 es
/*
Skybox: solo posición y coordenadas de textura, sin normales ni luz.
Basado en vs_color_texture.glsl del repo TC2008B.
*/

in vec4 a_position;
in vec2 a_texCoord;

uniform mat4 u_worldViewProjection;

out vec2 v_texCoord;

void main() {
    v_texCoord = a_texCoord;
    gl_Position = u_worldViewProjection * a_position;
}
