import React, { useEffect, useState } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';
import { useTheme } from '../context/ThemeContext';

export const GlassBackground: React.FC = () => {
  const { theme } = useTheme();
  
  // Only render for glass themes
  if (!theme.includes('glass')) return null;

  const isDark = theme === 'glass-dark';

  // Mouse tracking logic for subtle parallax
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  // Smooth out the mouse movement
  const springConfig = { damping: 25, stiffness: 70 };
  const springX = useSpring(mouseX, springConfig);
  const springY = useSpring(mouseY, springConfig);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      // Normalize coordinates -0.5 to 0.5
      const { innerWidth, innerHeight } = window;
      mouseX.set((e.clientX / innerWidth) - 0.5);
      mouseY.set((e.clientY / innerHeight) - 0.5);
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [mouseX, mouseY]);

  // Colors based on theme
  const colors = isDark 
    ? ['#4f46e5', '#818cf8', '#2dd4bf'] // Indigo / Violet / Teal (Dark Mode)
    : ['#60a5fa', '#a78bfa', '#f472b6']; // Blue / Purple / Pink (Light Mode)

  return (
    <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
      {/* 1. Static Gradient Base */}
      <div className={`absolute inset-0 ${isDark ? 'bg-slate-900' : 'bg-slate-100'} transition-colors duration-1000`} />

      {/* 2. Floating Orbs */}
      <motion.div 
         className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] rounded-full mix-blend-multiply filter blur-[80px] opacity-70"
         style={{ 
             backgroundColor: colors[0],
         }}
         animate={{
             x: [0, 100, 0],
             y: [0, 50, 0],
             scale: [1, 1.1, 1],
         }}
         transition={{
             duration: 20,
             repeat: Infinity,
             ease: "easeInOut"
         }}
      />

      <motion.div 
         className="absolute top-[20%] right-[-10%] w-[40vw] h-[40vw] rounded-full mix-blend-multiply filter blur-[80px] opacity-70"
         style={{ 
             backgroundColor: colors[1],
             x: springX // Reacts to mouse reversed (parallax)
         }}
         animate={{
             y: [0, -100, 0],
             scale: [1, 1.2, 1],
         }}
         transition={{
             duration: 25,
             repeat: Infinity,
             ease: "easeInOut"
         }}
      />

      <motion.div 
         className="absolute bottom-[-10%] left-[20%] w-[45vw] h-[45vw] rounded-full mix-blend-multiply filter blur-[80px] opacity-70"
         style={{ 
             backgroundColor: colors[2],
             y: springY // Reacts to mouse
         }}
         animate={{
             x: [0, -50, 0],
             scale: [1, 1.3, 1],
         }}
         transition={{
             duration: 22,
             repeat: Infinity,
             ease: "easeInOut"
         }}
      />
      
      {/* 3. Mouse Follower Spotlight (Subtle) */}
      <motion.div
        className="fixed top-0 left-0 w-[600px] h-[600px] rounded-full pointer-events-none opacity-20"
        style={{
            background: `radial-gradient(circle, ${isDark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.4)'} 0%, transparent 70%)`,
            left: -300, // Center offset
            top: -300,
            x: springX
        }}
      />

      {/* 4. Noise Texture Overlay */}
      <div className="bg-noise" />
    </div>
  );
};